import { Scalar } from 'yaml';

import { splitShellCommands, type ShellWord } from '@/shell/split';
import { valueToYaml } from '@/yaml/stringify';

export type ConvertResult =
  | { kind: 'empty' }
  | { kind: 'error'; message: string; notes: string[] }
  | { kind: 'ok'; yaml: string; notes: string[] };

/** The order keys are written in, roughly as people group them. Keys not listed come last. */
const KEY_ORDER = [
  'image',
  'container_name',
  'hostname',
  'domainname',
  'platform',
  'pull_policy',
  'restart',
  'entrypoint',
  'command',
  'working_dir',
  'user',
  'group_add',
  'init',
  'stdin_open',
  'tty',
  'privileged',
  'read_only',
  'cap_add',
  'cap_drop',
  'security_opt',
  'devices',
  'device_cgroup_rules',
  'gpus',
  'runtime',
  'isolation',
  'ipc',
  'pid',
  'uts',
  'userns_mode',
  'cgroup',
  'cgroup_parent',
  'network_mode',
  'networks',
  'mac_address',
  'ports',
  'expose',
  'dns',
  'dns_search',
  'dns_opt',
  'extra_hosts',
  'external_links',
  'environment',
  'env_file',
  'labels',
  'label_file',
  'volumes',
  'volumes_from',
  'tmpfs',
  'healthcheck',
  'logging',
  'mem_limit',
  'mem_reservation',
  'memswap_limit',
  'mem_swappiness',
  'shm_size',
  'cpus',
  'cpu_shares',
  'cpu_period',
  'cpu_quota',
  'cpu_rt_period',
  'cpu_rt_runtime',
  'cpuset',
  'pids_limit',
  'oom_kill_disable',
  'oom_score_adj',
  'ulimits',
  'sysctls',
  'storage_opt',
  'stop_signal',
  'stop_grace_period',
];

/** What the whole conversion collects across commands. */
type Context = {
  volumes: Map<string, Map<string, unknown>>;
  networks: Map<string, Map<string, unknown>>;
  variables: Set<string>;
  /** Whether `$(pwd)` was written as `${PWD}`. */
  pwdCommand: boolean;
  notes: string[];
};

type ServiceBuilder = {
  name: string | null;
  fields: Map<string, unknown>;
  notes: string[];
  /** Custom networks in the order given, with their settings. */
  networks: Map<string, Map<string, unknown>>;
  /** Network settings given with their own options, which apply to the first custom network. */
  networkSettings: Map<string, unknown>;
  networkModes: string[];
};

/** `label` is the option as written, such as `-p` or `--publish`, for notes. */
type Apply = (service: ServiceBuilder, value: string, context: Context, label: string) => void;

type OptionSpec = {
  names: string[];
  /** One-letter form, as in `-p`. */
  short?: string;
  takesValue: boolean;
  apply: Apply;
};

function set(key: string): Apply {
  return (service, value) => service.fields.set(key, value);
}

function push(key: string, convert: (value: string) => unknown = (value) => value): Apply {
  return (service, value) => list(service, key).push(convert(value));
}

function setInteger(key: string): Apply {
  return (service, value) => service.fields.set(key, integer(value));
}

function setFlag(key: string): Apply {
  return (service, value) => {
    if (isTrue(value)) service.fields.set(key, true);
    else service.fields.delete(key);
  };
}

function leftOut(reason: string): Apply {
  return (service, _value, _context, label) => service.notes.push(`${label} is left out: ${reason}`);
}

function list(service: ServiceBuilder, key: string): unknown[] {
  let items = service.fields.get(key) as unknown[] | undefined;
  if (!items) {
    items = [];
    service.fields.set(key, items);
  }
  return items;
}

function mapping(target: Map<string, unknown>, key: string): Map<string, unknown> {
  let map = target.get(key) as Map<string, unknown> | undefined;
  if (!map) {
    map = new Map();
    target.set(key, map);
  }
  return map;
}

function keyValue(apply: (service: ServiceBuilder, key: string, value: string) => void): Apply {
  return (service, value, _context, label) => {
    const at = value.indexOf('=');
    if (at <= 0) service.notes.push(`${label} ${value} is left out: it needs the form key=value.`);
    else apply(service, value.slice(0, at), value.slice(at + 1));
  };
}

const OPTIONS: OptionSpec[] = [
  { names: ['name'], takesValue: true, apply: (service, value) => {
      service.name = value;
      service.fields.set('container_name', value);
    } },
  { names: ['detach'], short: 'd', takesValue: false, apply: leftOut('run it with `docker compose up -d` instead.') },
  { names: ['interactive'], short: 'i', takesValue: false, apply: setFlag('stdin_open') },
  { names: ['tty'], short: 't', takesValue: false, apply: setFlag('tty') },
  { names: ['rm'], takesValue: false, apply: leftOut('Compose keeps containers until `docker compose down`.') },
  { names: ['publish'], short: 'p', takesValue: true, apply: push('ports', quoted) },
  { names: ['publish-all'], short: 'P', takesValue: false, apply: leftOut('Compose has no equivalent; list the ports.') },
  { names: ['expose'], takesValue: true, apply: push('expose', quoted) },
  { names: ['volume'], short: 'v', takesValue: true, apply: (service, value, context) => addVolume(service, value, context) },
  { names: ['mount'], takesValue: true, apply: (service, value, context) => addMount(service, value, context) },
  { names: ['volumes-from'], takesValue: true, apply: push('volumes_from', (value) => `container:${value}`) },
  { names: ['tmpfs'], takesValue: true, apply: push('tmpfs') },
  { names: ['env'], short: 'e', takesValue: true, apply: push('environment') },
  { names: ['env-file'], takesValue: true, apply: push('env_file') },
  { names: ['label'], short: 'l', takesValue: true, apply: push('labels') },
  { names: ['label-file'], takesValue: true, apply: push('label_file') },
  { names: ['network', 'net'], takesValue: true, apply: (service, value) => addNetwork(service, value) },
  { names: ['network-alias', 'net-alias'], takesValue: true, apply: (service, value) => {
      mapping(service.networkSettings, 'aliases').set(value, true);
    } },
  { names: ['ip'], takesValue: true, apply: (service, value) => service.networkSettings.set('ipv4_address', value) },
  { names: ['ip6'], takesValue: true, apply: (service, value) => service.networkSettings.set('ipv6_address', value) },
  { names: ['mac-address'], takesValue: true, apply: set('mac_address') },
  { names: ['link'], takesValue: true, apply: push('external_links') },
  { names: ['restart'], takesValue: true, apply: set('restart') },
  { names: ['hostname'], short: 'h', takesValue: true, apply: set('hostname') },
  { names: ['domainname'], takesValue: true, apply: set('domainname') },
  { names: ['workdir'], short: 'w', takesValue: true, apply: set('working_dir') },
  { names: ['user'], short: 'u', takesValue: true, apply: set('user') },
  { names: ['group-add'], takesValue: true, apply: push('group_add') },
  { names: ['entrypoint'], takesValue: true, apply: (service, value) => {
      // docker run takes the entry point as one word, while Compose would split a string at spaces.
      service.fields.set('entrypoint', value === '' ? [] : /[\s'"\\]/.test(value) ? [value] : value);
    } },
  { names: ['platform'], takesValue: true, apply: set('platform') },
  { names: ['pull'], takesValue: true, apply: set('pull_policy') },
  { names: ['cap-add'], takesValue: true, apply: push('cap_add') },
  { names: ['cap-drop'], takesValue: true, apply: push('cap_drop') },
  { names: ['privileged'], takesValue: false, apply: setFlag('privileged') },
  { names: ['read-only'], takesValue: false, apply: setFlag('read_only') },
  { names: ['init'], takesValue: false, apply: setFlag('init') },
  { names: ['security-opt'], takesValue: true, apply: push('security_opt') },
  { names: ['device'], takesValue: true, apply: push('devices') },
  { names: ['device-cgroup-rule'], takesValue: true, apply: push('device_cgroup_rules') },
  { names: ['gpus'], takesValue: true, apply: (service, value) => service.fields.set('gpus', gpus(value)) },
  { names: ['runtime'], takesValue: true, apply: set('runtime') },
  { names: ['isolation'], takesValue: true, apply: set('isolation') },
  { names: ['ipc'], takesValue: true, apply: set('ipc') },
  { names: ['pid'], takesValue: true, apply: set('pid') },
  { names: ['uts'], takesValue: true, apply: set('uts') },
  { names: ['userns'], takesValue: true, apply: set('userns_mode') },
  { names: ['cgroupns'], takesValue: true, apply: set('cgroup') },
  { names: ['cgroup-parent'], takesValue: true, apply: set('cgroup_parent') },
  { names: ['dns'], takesValue: true, apply: push('dns') },
  { names: ['dns-search'], takesValue: true, apply: push('dns_search') },
  { names: ['dns-option', 'dns-opt'], takesValue: true, apply: push('dns_opt') },
  { names: ['add-host'], takesValue: true, apply: push('extra_hosts') },
  { names: ['memory'], short: 'm', takesValue: true, apply: set('mem_limit') },
  { names: ['memory-reservation'], takesValue: true, apply: set('mem_reservation') },
  { names: ['memory-swap'], takesValue: true, apply: (service, value) => service.fields.set('memswap_limit', value === '-1' ? -1 : value) },
  { names: ['memory-swappiness'], takesValue: true, apply: setInteger('mem_swappiness') },
  { names: ['shm-size'], takesValue: true, apply: set('shm_size') },
  { names: ['cpus'], takesValue: true, apply: (service, value) => service.fields.set('cpus', /^\d+(\.\d+)?$/.test(value) ? Number(value) : value) },
  { names: ['cpu-shares'], short: 'c', takesValue: true, apply: setInteger('cpu_shares') },
  { names: ['cpu-period'], takesValue: true, apply: setInteger('cpu_period') },
  { names: ['cpu-quota'], takesValue: true, apply: setInteger('cpu_quota') },
  { names: ['cpu-rt-period'], takesValue: true, apply: setInteger('cpu_rt_period') },
  { names: ['cpu-rt-runtime'], takesValue: true, apply: setInteger('cpu_rt_runtime') },
  { names: ['cpuset-cpus'], takesValue: true, apply: set('cpuset') },
  { names: ['pids-limit'], takesValue: true, apply: setInteger('pids_limit') },
  { names: ['oom-kill-disable'], takesValue: false, apply: setFlag('oom_kill_disable') },
  { names: ['oom-score-adj'], takesValue: true, apply: setInteger('oom_score_adj') },
  { names: ['ulimit'], takesValue: true, apply: keyValue((service, key, value) => {
      const [soft, hard] = value.split(':');
      const limits = mapping(service.fields, 'ulimits');
      limits.set(key, hard === undefined || hard === soft ? integer(soft) : new Map([['soft', integer(soft)], ['hard', integer(hard)]]));
    }) },
  { names: ['sysctl'], takesValue: true, apply: keyValue((service, key, value) => mapping(service.fields, 'sysctls').set(key, value)) },
  { names: ['storage-opt'], takesValue: true, apply: keyValue((service, key, value) => mapping(service.fields, 'storage_opt').set(key, value)) },
  { names: ['health-cmd'], takesValue: true, apply: (service, value) => healthcheck(service).set('test', ['CMD-SHELL', value]) },
  { names: ['health-interval'], takesValue: true, apply: (service, value) => healthcheck(service).set('interval', value) },
  { names: ['health-timeout'], takesValue: true, apply: (service, value) => healthcheck(service).set('timeout', value) },
  { names: ['health-retries'], takesValue: true, apply: (service, value) => healthcheck(service).set('retries', integer(value)) },
  { names: ['health-start-period'], takesValue: true, apply: (service, value) => healthcheck(service).set('start_period', value) },
  { names: ['health-start-interval'], takesValue: true, apply: (service, value) => healthcheck(service).set('start_interval', value) },
  { names: ['no-healthcheck'], takesValue: false, apply: (service, value) => {
      if (isTrue(value)) healthcheck(service).set('disable', true);
    } },
  { names: ['log-driver'], takesValue: true, apply: (service, value) => mapping(service.fields, 'logging').set('driver', value) },
  { names: ['log-opt'], takesValue: true, apply: keyValue((service, key, value) => {
      mapping(mapping(service.fields, 'logging'), 'options').set(key, value);
    }) },
  { names: ['stop-signal'], takesValue: true, apply: set('stop_signal') },
  { names: ['stop-timeout'], takesValue: true, apply: (service, value) => service.fields.set('stop_grace_period', /^\d+$/.test(value) ? `${value}s` : value) },
  { names: ['attach'], short: 'a', takesValue: true, apply: leftOut('`docker compose up` attaches to every service.') },
  { names: ['cidfile'], takesValue: true, apply: leftOut('Compose has no equivalent.') },
  { names: ['detach-keys'], takesValue: true, apply: leftOut('it only matters to an attached terminal.') },
  { names: ['sig-proxy'], takesValue: false, apply: leftOut('Compose has no equivalent.') },
  { names: ['quiet'], short: 'q', takesValue: false, apply: leftOut('it only changes what docker run prints.') },
  { names: ['disable-content-trust'], takesValue: false, apply: leftOut('Compose has no equivalent.') },
  ...[
    'annotation',
    'blkio-weight',
    'blkio-weight-device',
    'cpuset-mems',
    'device-read-bps',
    'device-read-iops',
    'device-write-bps',
    'device-write-iops',
    'kernel-memory',
    'link-local-ip',
    'volume-driver',
    'io-maxbandwidth',
    'io-maxiops',
    'cpu-count',
    'cpu-percent',
  ].map((name): OptionSpec => ({ names: [name], takesValue: true, apply: leftOut('this tool does not convert it.') })),
];

const LONG = new Map(OPTIONS.flatMap((option) => option.names.map((name) => [name, option] as const)));
const SHORT = new Map(OPTIONS.filter((option) => option.short).map((option) => [option.short!, option] as const));

/** Converts one or more `docker run` commands into a Compose file with one service for each. */
export function convertDockerRun(input: string): ConvertResult {
  if (input.trim() === '') return { kind: 'empty' };
  const split = splitShellCommands(input);
  if (!split.ok) return { kind: 'error', message: split.message, notes: [] };

  const context: Context = { volumes: new Map(), networks: new Map(), variables: new Set(), pwdCommand: false, notes: [] };
  const services = new Map<string, Map<string, unknown>>();
  const serviceNotes: [string, string[]][] = [];

  for (const words of split.commands) {
    const run = findRunArguments(words);
    if (!run.ok) {
      context.notes.push(run.message);
      continue;
    }
    const built = buildService(run.args, context);
    if (!built.ok) {
      context.notes.push(built.message);
      continue;
    }
    const name = uniqueName(built.name, services);
    services.set(name, built.fields);
    serviceNotes.push([name, built.notes]);
  }

  const notes: string[] = [];
  for (const [name, list] of serviceNotes) {
    for (const note of list) notes.push(services.size > 1 ? `${name}: ${note}` : note);
  }
  notes.push(...context.notes);
  if (services.size === 0) {
    return { kind: 'error', message: 'Found no docker run command.', notes: [...new Set(notes)] };
  }

  const root = new Map<string, unknown>([['services', services]]);
  if (context.volumes.size > 0) root.set('volumes', context.volumes);
  if (context.networks.size > 0) root.set('networks', context.networks);
  const yaml = valueToYaml(root);

  // Only what is still in the file: $(pwd) at the start of a host path became ./ instead.
  const kept = [...context.variables].filter((variable) => yaml.includes(variable));
  if (context.pwdCommand && yaml.includes('${PWD}')) {
    notes.push('$(pwd) is written as ${PWD}, the folder Compose is run from.');
  }
  if (kept.length > 0) {
    notes.push(`Kept ${kept.join(', ')} as written: Compose fills variables in from the environment or a .env file.`);
  }
  if (yaml.includes('$$')) notes.push('A plain $ is written as $$, so Compose does not read it as a variable.');
  return { kind: 'ok', yaml, notes: [...new Set(notes)] };
}

type RunArguments = { ok: true; args: ShellWord[] } | { ok: false; message: string };

/** The words after `docker run`, skipping a prompt, `sudo` and variable assignments before it. */
function findRunArguments(words: ShellWord[]): RunArguments {
  let i = 0;
  if (words[i]?.text === '$' || words[i]?.text === '#') i += 1;
  for (;;) {
    const text = words[i]?.text ?? '';
    if (text === 'sudo') {
      i += 1;
      while (words[i]?.text.startsWith('-')) i += /^-[ugCDhpRrT]$/.test(words[i].text) ? 2 : 1;
    } else if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(text)) {
      i += 1;
    } else {
      break;
    }
  }
  const shown = words.map((word) => word.text).join(' ');
  const short = shown.length > 40 ? `${shown.slice(0, 37)}...` : shown;
  if (!/(^|\/)docker$/.test(words[i]?.text ?? '')) return { ok: false, message: `Skipped "${short}": it is not a docker run command.` };
  i += 1;
  if (words[i]?.text === 'container') i += 1;
  if (words[i]?.text !== 'run' && words[i]?.text !== 'create') {
    return { ok: false, message: `Skipped "${short}": it is not a docker run command.` };
  }
  return { ok: true, args: words.slice(i + 1) };
}

type Built = { ok: true; name: string; fields: Map<string, unknown>; notes: string[] } | { ok: false; message: string };

function buildService(args: ShellWord[], context: Context): Built {
  const service: ServiceBuilder = {
    name: null,
    fields: new Map(),
    notes: [],
    networks: new Map(),
    networkSettings: new Map(),
    networkModes: [],
  };
  let i = 0;
  const valueAfter = (option: string): string | null => {
    if (i + 1 >= args.length) {
      service.notes.push(`${option} is left out: it needs a value.`);
      return null;
    }
    i += 1;
    return composeText(args[i], context);
  };

  for (; i < args.length; i += 1) {
    const word = args[i];
    const text = word.text;
    if (text === '--') {
      i += 1;
      break;
    }
    if (!text.startsWith('-') || text === '-') break;

    const written = composeText(word, context);
    if (text.startsWith('--')) {
      const at = written.indexOf('=');
      const name = (at < 0 ? written : written.slice(0, at)).slice(2);
      const option = LONG.get(name);
      if (!option) {
        service.notes.push(
          at < 0
            ? `--${name} is not supported and is left out. If it takes a value, write it as --${name}=value.`
            : `--${name} is not supported and is left out.`,
        );
        continue;
      }
      if (option.takesValue) {
        const value = at < 0 ? valueAfter(`--${name}`) : written.slice(at + 1);
        if (value !== null) option.apply(service, value, context, `--${name}`);
      } else {
        option.apply(service, at < 0 ? 'true' : written.slice(at + 1), context, `--${name}`);
      }
      continue;
    }

    // One or more one-letter options, as in -dit, -p80:80 or -e=FOO=bar.
    for (let j = 1; j < written.length; j += 1) {
      const letter = written[j];
      const option = SHORT.get(letter);
      if (!option) {
        service.notes.push(`-${letter} is not supported and is left out.`);
        continue;
      }
      if (!option.takesValue) {
        option.apply(service, 'true', context, `-${letter}`);
        continue;
      }
      let rest = written.slice(j + 1);
      if (rest.startsWith('=')) rest = rest.slice(1);
      const value = rest !== '' ? rest : valueAfter(`-${letter}`);
      if (value !== null) option.apply(service, value, context, `-${letter}`);
      break;
    }
  }

  if (i >= args.length) return { ok: false, message: 'Skipped a docker run command with no image.' };
  const image = composeText(args[i], context);
  const command = args.slice(i + 1).map((word) => composeText(word, context));
  service.fields.set('image', image);
  if (command.length > 0) service.fields.set('command', command);

  finishNetworks(service, context);
  const fields = new Map<string, unknown>();
  for (const key of KEY_ORDER) if (service.fields.has(key)) fields.set(key, service.fields.get(key));
  for (const [key, value] of service.fields) if (!fields.has(key)) fields.set(key, value);
  return { ok: true, name: serviceName(service.name, image), fields, notes: service.notes };
}

/**
 * A word as Compose should read it. Variables Compose understands are kept; a plain `$`, and variables and command
 * substitutions Compose cannot fill in, become `$$`. `$(pwd)` becomes `${PWD}`.
 */
function composeText(word: ShellWord, context: Context): string {
  let out = '';
  for (const part of word.parts) {
    if (part.kind === 'text') {
      out += part.text.replace(/\$/g, () => '$$');
    } else if (part.kind === 'variable') {
      if (/^\$[A-Za-z_][A-Za-z0-9_]*$/.test(part.text) || /^\$\{[A-Za-z_][A-Za-z0-9_]*(:?[-?+][^}]*)?\}$/.test(part.text)) {
        context.variables.add(part.text);
        out += part.text;
      } else {
        context.notes.push(`${part.text} is not a variable Compose can fill in, so it is kept as plain text ($$).`);
        out += part.text.replace(/\$/g, () => '$$');
      }
    } else if (/^(\$\(\s*pwd\s*\)|`\s*pwd\s*`)$/.test(part.text)) {
      context.pwdCommand = true;
      out += '${PWD}';
    } else {
      context.notes.push(`${part.text} is not run: Compose cannot run commands, so it is kept as plain text.`);
      out += part.text.replace(/\$/g, () => '$$');
    }
  }
  return out;
}

/** A host path relative to the Compose file when it starts in the current folder. */
function hostPath(path: string): string {
  const match = /^(\$\{PWD\}|\$PWD)(?=\/|$)/.exec(path);
  return match ? `.${path.slice(match[0].length)}` : path;
}

const NAMED_VOLUME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

function addVolume(service: ServiceBuilder, value: string, context: Context) {
  const parts = value.split(':');
  if (parts.length === 1) {
    list(service, 'volumes').push(value);
    return;
  }
  const [source, ...rest] = parts;
  if (NAMED_VOLUME.test(source)) declareVolume(context, source);
  list(service, 'volumes').push([hostPath(source), ...rest].join(':'));
}

function declareVolume(context: Context, name: string): Map<string, unknown> {
  let volume = context.volumes.get(name);
  if (!volume) {
    // Without a name, Compose would make a new volume called <project>_<name> instead of using this one.
    volume = new Map([['name', name]]);
    context.volumes.set(name, volume);
  }
  return volume;
}

function addMount(service: ServiceBuilder, value: string, context: Context) {
  const mount = new Map<string, unknown>([['type', 'volume']]);
  const sub = (key: string) => mapping(mount, key);
  const driverOptions: [string, string][] = [];
  let driver: string | null = null;
  for (const field of splitCsv(value)) {
    const at = field.indexOf('=');
    const key = (at < 0 ? field : field.slice(0, at)).trim().toLowerCase();
    const fieldValue = at < 0 ? null : field.slice(at + 1);
    switch (key) {
      case 'type':
        mount.set('type', fieldValue ?? 'volume');
        break;
      case 'source':
      case 'src':
        mount.set('source', fieldValue ?? '');
        break;
      case 'target':
      case 'destination':
      case 'dst':
        mount.set('target', fieldValue ?? '');
        break;
      case 'readonly':
      case 'ro':
        if (isTrue(fieldValue ?? 'true')) mount.set('read_only', true);
        break;
      case 'bind-propagation':
        sub('bind').set('propagation', fieldValue);
        break;
      case 'volume-nocopy':
        if (isTrue(fieldValue ?? 'true')) sub('volume').set('nocopy', true);
        break;
      case 'volume-subpath':
        sub('volume').set('subpath', fieldValue);
        break;
      case 'image-subpath':
        sub('image').set('subpath', fieldValue);
        break;
      case 'tmpfs-size':
        sub('tmpfs').set('size', fieldValue !== null && /^\d+$/.test(fieldValue) ? Number(fieldValue) : fieldValue);
        break;
      case 'tmpfs-mode':
        sub('tmpfs').set('mode', octal(fieldValue ?? ''));
        break;
      case 'consistency':
        mount.set('consistency', fieldValue);
        break;
      case 'volume-driver':
        driver = fieldValue;
        break;
      case 'volume-opt': {
        const optionAt = (fieldValue ?? '').indexOf('=');
        if (optionAt > 0) driverOptions.push([fieldValue!.slice(0, optionAt), fieldValue!.slice(optionAt + 1)]);
        break;
      }
      default:
        service.notes.push(`--mount ${key} is not supported and is left out.`);
    }
  }
  const source = mount.get('source');
  if (typeof source === 'string') {
    if (mount.get('type') === 'bind') mount.set('source', hostPath(source));
    if (mount.get('type') === 'volume' && NAMED_VOLUME.test(source)) {
      const volume = declareVolume(context, source);
      if (driver !== null) volume.set('driver', driver);
      if (driverOptions.length > 0) volume.set('driver_opts', new Map(driverOptions));
      driver = null;
      driverOptions.length = 0;
    }
  }
  if (driver !== null || driverOptions.length > 0) {
    service.notes.push('--mount volume-driver and volume-opt are left out: they need a named volume as the source.');
  }
  // Keys in the order the Compose reference lists them.
  const ordered = new Map<string, unknown>();
  for (const key of ['type', 'source', 'target', 'read_only', 'consistency', 'bind', 'volume', 'image', 'tmpfs']) {
    if (mount.has(key)) ordered.set(key, mount.get(key));
  }
  list(service, 'volumes').push(ordered);
}

/** Splits a comma-separated value, keeping commas inside double quotes, as docker reads --mount and --gpus. */
export function splitCsv(value: string): string[] {
  const fields: string[] = [];
  let current = '';
  let quoted = false;
  for (const c of value) {
    if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) {
      fields.push(current);
      current = '';
    } else current += c;
  }
  fields.push(current);
  return fields.filter((field) => field !== '');
}

function gpus(value: string): unknown {
  const request = new Map<string, unknown>();
  for (const field of splitCsv(value)) {
    const at = field.indexOf('=');
    const key = at < 0 ? '' : field.slice(0, at);
    const fieldValue = at < 0 ? field : field.slice(at + 1);
    if (key === '' || key === 'count') request.set('count', fieldValue === 'all' ? 'all' : integer(fieldValue));
    else if (key === 'device') request.set('device_ids', fieldValue.split(','));
    else if (key === 'driver') request.set('driver', fieldValue);
    else if (key === 'capabilities') request.set('capabilities', fieldValue.split(','));
    else if (key === 'options') request.set('options', new Map(splitCsv(fieldValue).map((option) => option.split('=', 2) as [string, string])));
  }
  if (request.size === 1 && request.get('count') === 'all') return 'all';
  return [request];
}

function addNetwork(service: ServiceBuilder, value: string) {
  if (['host', 'none', 'bridge', 'default'].includes(value) || value.startsWith('container:')) {
    service.networkModes.push(value === 'default' ? 'bridge' : value);
    return;
  }
  // The long form, as in name=front,alias=web.
  if (value.includes('=')) {
    let name = '';
    const settings = new Map<string, unknown>();
    for (const field of splitCsv(value)) {
      const at = field.indexOf('=');
      const key = field.slice(0, at);
      const fieldValue = field.slice(at + 1);
      if (key === 'name') name = fieldValue;
      else if (key === 'alias') mapping(settings, 'aliases').set(fieldValue, true);
      else if (key === 'ip') settings.set('ipv4_address', fieldValue);
      else if (key === 'ip6') settings.set('ipv6_address', fieldValue);
      else if (key === 'mac-address') settings.set('mac_address', fieldValue);
      else service.notes.push(`--network ${key} is not supported and is left out.`);
    }
    if (name !== '') service.networks.set(name, settings);
    return;
  }
  if (!service.networks.has(value)) service.networks.set(value, new Map());
}

function finishNetworks(service: ServiceBuilder, context: Context) {
  const custom = [...service.networks];
  if (service.networkSettings.size > 0) {
    if (custom.length === 0) {
      service.notes.push('--network-alias, --ip and --ip6 are left out: they need a user-defined network.');
    } else {
      for (const [key, value] of service.networkSettings) custom[0][1].set(key, value);
    }
  }
  if (service.networkModes.length > 0) {
    service.fields.set('network_mode', service.networkModes[0]);
    if (custom.length > 0) {
      service.notes.push(`--network ${custom.map(([name]) => name).join(', ')} is left out: Compose cannot join other networks with network_mode.`);
      return;
    }
  }
  if (custom.length === 0) return;
  for (const [name] of custom) {
    // docker run needs the network to exist already, so Compose should use it rather than make its own.
    if (!context.networks.has(name)) context.networks.set(name, new Map([['external', true]]));
  }
  if (custom.every(([, settings]) => settings.size === 0)) {
    service.fields.set('networks', custom.map(([name]) => name));
    return;
  }
  const networks = new Map<string, unknown>();
  for (const [name, settings] of custom) {
    const aliases = settings.get('aliases') as Map<string, unknown> | undefined;
    if (aliases) settings.set('aliases', [...aliases.keys()]);
    networks.set(name, settings);
  }
  service.fields.set('networks', networks);
}

function healthcheck(service: ServiceBuilder): Map<string, unknown> {
  return mapping(service.fields, 'healthcheck');
}

/** A service name Compose accepts, from --name or else the image's name. */
function serviceName(name: string | null, image: string): string {
  const fromName = (name ?? '').replace(/^\//, '').replace(/[^A-Za-z0-9._-]/g, '');
  if (fromName !== '') return fromName;
  const last = image.split('@')[0].split('/').pop() ?? '';
  const base = last.split(':')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return base || 'app';
}

function uniqueName(name: string, taken: Map<string, unknown>): string {
  if (!taken.has(name)) return name;
  let n = 2;
  while (taken.has(`${name}-${n}`)) n += 1;
  return `${name}-${n}`;
}

function isTrue(value: string): boolean {
  return !['false', '0', 'no'].includes(value.toLowerCase());
}

function integer(value: string): number | string {
  return /^-?\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : value;
}

/** A file mode written in octal, as 0o1770, or the text as given if it is not one. */
function octal(value: string): Scalar | string {
  if (!/^0?[0-7]{1,4}$/.test(value)) return value;
  const digits = value.replace(/^0(?=.)/, '');
  const scalar = new Scalar(parseInt(digits, 8));
  scalar.source = `0o${digits}`;
  return scalar;
}

/** Always in double quotes, as ports are written, so no YAML reader takes 8080:80 or 53/udp for anything else. */
function quoted(value: string): Scalar {
  const scalar = new Scalar(value);
  scalar.type = Scalar.QUOTE_DOUBLE;
  return scalar;
}
