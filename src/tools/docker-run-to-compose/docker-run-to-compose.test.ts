import { parseYaml } from '@/yaml/parse';
import { yamlToJs } from '@/yaml/to-js';

import { convertDockerRun, splitCsv } from './docker-run-to-compose';

/** The Compose file as plain values, read back with the app's YAML reader, and its notes. */
function convert(input: string): { compose: Record<string, unknown>; notes: string[]; yaml: string } {
  const result = convertDockerRun(input);
  if (result.kind !== 'ok') throw new Error(result.kind === 'error' ? result.message : 'empty');
  const parsed = parseYaml(result.yaml);
  if (!parsed.ok) throw new Error(parsed.error.message);
  const js = yamlToJs(parsed.documents[0]);
  if (!js.ok) throw new Error(js.message);
  return { compose: js.value as Record<string, unknown>, notes: result.notes, yaml: result.yaml };
}

/** The one service of a command. */
function service(input: string): Record<string, unknown> {
  const services = convert(input).compose.services as Record<string, Record<string, unknown>>;
  return Object.values(services)[0];
}

/** The service made from `docker run <options> nginx`, written with each set of options in turn. */
function bothForms(...forms: string[]): Record<string, unknown> {
  const results = forms.map((options) => service(`docker run ${options} nginx`));
  for (const result of results.slice(1)) expect(result).toEqual(results[0]);
  return results[0];
}

describe('convertDockerRun', () => {
  it('does nothing with blank input', () => {
    expect(convertDockerRun('  \n ')).toEqual({ kind: 'empty' });
  });

  it('writes a simple command', () => {
    const result = convertDockerRun('docker run -d --name web -p 8080:80 nginx');
    expect(result).toEqual({
      kind: 'ok',
      yaml: 'services:\n  web:\n    image: nginx\n    container_name: web\n    ports:\n      - "8080:80"\n',
      notes: ['-d is left out: run it with `docker compose up -d` instead.'],
    });
  });

  it('has no version key', () => {
    expect(convert('docker run nginx').yaml).not.toMatch(/version/);
  });

  it('names the service after the image when there is no --name', () => {
    expect(Object.keys(convert('docker run registry.example.com/team/web-app:1.2@sha256:abc').compose.services as object))
      .toEqual(['web-app']);
  });

  it('accepts a prompt, sudo, variable assignments and docker container run', () => {
    for (const input of [
      '$ docker run nginx',
      'sudo docker run nginx',
      'sudo -u root -E docker run nginx',
      'DOCKER_HOST=unix:///var/run/docker.sock docker run nginx',
      'docker container run nginx',
      '/usr/bin/docker run nginx',
    ]) {
      expect(service(input)).toEqual({ image: 'nginx' });
    }
  });

  it('makes a service for each command, joined by new lines or &&', () => {
    const { compose } = convert('docker run -d --name db postgres:17\ndocker run -d redis && docker run redis');
    expect(Object.keys(compose.services as object)).toEqual(['db', 'redis', 'redis-2']);
  });

  it('notes commands that are not docker run', () => {
    const result = convertDockerRun('docker network create front && docker run nginx');
    expect(result).toMatchObject({ kind: 'ok', notes: ['Skipped "docker network create front": it is not a docker run command.'] });
    expect(convertDockerRun('ls -la')).toEqual({
      kind: 'error',
      message: 'Found no docker run command.',
      notes: ['Skipped "ls -la": it is not a docker run command.'],
    });
  });

  it('reports a command with no image', () => {
    expect(convertDockerRun('docker run -d -p 80:80')).toMatchObject({
      kind: 'error',
      notes: ['Skipped a docker run command with no image.'],
    });
  });

  it('reports quotes that are not closed', () => {
    expect(convertDockerRun('docker run -e "A=b nginx')).toEqual({
      kind: 'error',
      message: 'A double quote is not closed.',
      notes: [],
    });
  });

  it('follows shell quoting and line continuations', () => {
    const input = [
      'docker run \\',
      '  --name "my web" \\',
      "  -e 'GREETING=hello world' \\",
      '  -e MOTTO="say \\"hi\\"" \\',
      '  -e PATHS=a\\ b \\',
      '  nginx sh -c \'echo "$HOSTNAME"\'',
    ].join('\n');
    expect(service(input)).toEqual({
      image: 'nginx',
      container_name: 'my web',
      command: ['sh', '-c', 'echo "$$HOSTNAME"'],
      environment: ['GREETING=hello world', 'MOTTO=say "hi"', 'PATHS=a b'],
    });
    expect(Object.keys(convert(input).compose.services as object)).toEqual(['myweb']);
  });

  it('combines one-letter options', () => {
    expect(service('docker run -dit nginx')).toEqual({ image: 'nginx', stdin_open: true, tty: true });
    expect(service('docker run -it -p80:80 -e=A=1 -dp 81:81 nginx')).toEqual({
      image: 'nginx',
      stdin_open: true,
      tty: true,
      ports: ['80:80', '81:81'],
      environment: ['A=1'],
    });
  });

  it('takes the words after the image as the command, and -- as the end of options', () => {
    expect(service("docker run nginx nginx -g 'daemon off;'")).toEqual({
      image: 'nginx',
      command: ['nginx', '-g', 'daemon off;'],
    });
    expect(service('docker run -- redis --port 7000')).toEqual({ image: 'redis', command: ['--port', '7000'] });
  });

  describe('options, in both forms', () => {
    it('--name', () => {
      expect(bothForms('--name web', '--name=web')).toEqual({ image: 'nginx', container_name: 'web' });
    });

    it('-p and --publish, always quoted', () => {
      const result = bothForms(
        '-p 8080:80 -p 127.0.0.1:53:53/udp -p 3000-3005',
        '--publish 8080:80 --publish=127.0.0.1:53:53/udp -p3000-3005',
      );
      expect(result.ports).toEqual(['8080:80', '127.0.0.1:53:53/udp', '3000-3005']);
      expect(convert('docker run -p 22:22 nginx').yaml).toContain('- "22:22"');
    });

    it('--expose', () => {
      expect(bothForms('--expose 80', '--expose=80').expose).toEqual(['80']);
    });

    it('-v and --volume, with named volumes declared', () => {
      const { compose } = convert(
        'docker run -v pgdata:/var/lib/postgresql/data --volume=/srv/conf:/etc/postgresql:ro -v /tmp/cache -v "$(pwd)/init:/docker-entrypoint-initdb.d" -v ${PWD}:/app postgres',
      );
      expect(compose).toEqual({
        services: {
          postgres: {
            image: 'postgres',
            volumes: [
              'pgdata:/var/lib/postgresql/data',
              '/srv/conf:/etc/postgresql:ro',
              '/tmp/cache',
              './init:/docker-entrypoint-initdb.d',
              '.:/app',
            ],
          },
        },
        volumes: { pgdata: { name: 'pgdata' } },
      });
    });

    it('--mount, in the long syntax', () => {
      const { compose } = convert(
        [
          'docker run',
          '--mount type=bind,source="$(pwd)"/site,target=/usr/share/nginx/html,readonly,bind-propagation=rslave',
          '--mount=src=cache,dst=/cache,volume-nocopy,volume-driver=local,volume-opt=type=tmpfs,volume-opt=device=tmpfs',
          '--mount type=tmpfs,destination=/run,tmpfs-size=65536,tmpfs-mode=1770',
          'nginx',
        ].join(' '),
      );
      expect(compose).toEqual({
        services: {
          nginx: {
            image: 'nginx',
            volumes: [
              {
                type: 'bind',
                source: './site',
                target: '/usr/share/nginx/html',
                read_only: true,
                bind: { propagation: 'rslave' },
              },
              { type: 'volume', source: 'cache', target: '/cache', volume: { nocopy: true } },
              { type: 'tmpfs', target: '/run', tmpfs: { size: 65536, mode: 0o1770 } },
            ],
          },
        },
        volumes: { cache: { name: 'cache', driver: 'local', driver_opts: { type: 'tmpfs', device: 'tmpfs' } } },
      });
    });

    it('--volumes-from', () => {
      expect(bothForms('--volumes-from data', '--volumes-from=data').volumes_from).toEqual(['container:data']);
    });

    it('--tmpfs', () => {
      expect(bothForms('--tmpfs /run:rw,size=64m', '--tmpfs=/run:rw,size=64m').tmpfs).toEqual(['/run:rw,size=64m']);
    });

    it('-e and --env, --env-file', () => {
      const result = bothForms('-e A=1 -e B --env-file .env', '--env A=1 --env=B --env-file=.env');
      expect(result).toMatchObject({ environment: ['A=1', 'B'], env_file: ['.env'] });
    });

    it('-l and --label, --label-file', () => {
      const result = bothForms(
        '-l com.example.team=web --label-file labels.txt',
        '--label=com.example.team=web --label-file=labels.txt',
      );
      expect(result).toMatchObject({ labels: ['com.example.team=web'], label_file: ['labels.txt'] });
    });

    it('--network with a custom network, declared external', () => {
      const { compose } = convert('docker run --network front --net=back nginx');
      expect(compose).toEqual({
        services: { nginx: { image: 'nginx', networks: ['front', 'back'] } },
        networks: { front: { external: true }, back: { external: true } },
      });
    });

    it('--network-alias, --ip and the long --network form', () => {
      expect(service('docker run --network front --network-alias www --ip=172.20.0.5 nginx').networks).toEqual({
        front: { aliases: ['www'], ipv4_address: '172.20.0.5' },
      });
      expect(service('docker run --network name=front,alias=www nginx').networks).toEqual({ front: { aliases: ['www'] } });
    });

    it('--network host, none and container: as network_mode', () => {
      expect(bothForms('--network host', '--network=host', '--net host')).toEqual({ image: 'nginx', network_mode: 'host' });
      expect(service('docker run --network container:vpn nginx').network_mode).toBe('container:vpn');
    });

    it('--restart, quoting "no"', () => {
      expect(bothForms('--restart unless-stopped', '--restart=unless-stopped').restart).toBe('unless-stopped');
      expect(service('docker run --restart no nginx').restart).toBe('no');
      expect(convert('docker run --restart no nginx').yaml).toContain('restart: "no"');
      expect(service('docker run --restart on-failure:3 nginx').restart).toBe('on-failure:3');
    });

    it('-h and --hostname, --domainname', () => {
      expect(bothForms('-h web --domainname example.com', '--hostname=web --domainname=example.com')).toMatchObject({
        hostname: 'web',
        domainname: 'example.com',
      });
    });

    it('-w and --workdir', () => {
      expect(bothForms('-w /app', '--workdir=/app', '-w/app').working_dir).toBe('/app');
    });

    it('-u and --user, as a string', () => {
      expect(bothForms('-u 1000:1000', '--user=1000:1000').user).toBe('1000:1000');
      expect(service('docker run -u 1000 nginx').user).toBe('1000');
    });

    it('--entrypoint as one word', () => {
      expect(bothForms('--entrypoint /bin/sh', '--entrypoint=/bin/sh').entrypoint).toBe('/bin/sh');
      expect(service('docker run --entrypoint "/my script" nginx').entrypoint).toEqual(['/my script']);
      expect(service('docker run --entrypoint "" nginx').entrypoint).toEqual([]);
    });

    it('--cap-add, --cap-drop and --privileged', () => {
      expect(
        bothForms('--cap-add NET_ADMIN --cap-drop ALL --privileged', '--cap-add=NET_ADMIN --cap-drop=ALL --privileged=true'),
      ).toMatchObject({ cap_add: ['NET_ADMIN'], cap_drop: ['ALL'], privileged: true });
      expect(service('docker run --privileged=false nginx').privileged).toBeUndefined();
    });

    it('--device, --dns, --dns-search, --dns-option and --add-host', () => {
      expect(
        bothForms(
          '--device /dev/ttyUSB0 --dns 1.1.1.1 --dns-search example.com --dns-option use-vc --add-host db:10.0.0.5',
          '--device=/dev/ttyUSB0 --dns=1.1.1.1 --dns-search=example.com --dns-option=use-vc --add-host=db:10.0.0.5',
        ),
      ).toMatchObject({
        devices: ['/dev/ttyUSB0'],
        dns: ['1.1.1.1'],
        dns_search: ['example.com'],
        dns_opt: ['use-vc'],
        extra_hosts: ['db:10.0.0.5'],
      });
    });

    it('-m and --memory, --cpus and other resource limits', () => {
      expect(
        bothForms(
          '-m 512m --memory-reservation 256m --memory-swap 1g --cpus 1.5 -c 512 --cpuset-cpus 0-3 --pids-limit 100 --shm-size 1g',
          '--memory=512m --memory-reservation=256m --memory-swap=1g --cpus=1.5 --cpu-shares=512 --cpuset-cpus=0-3 --pids-limit=100 --shm-size=1g',
        ),
      ).toMatchObject({
        mem_limit: '512m',
        mem_reservation: '256m',
        memswap_limit: '1g',
        cpus: 1.5,
        cpu_shares: 512,
        cpuset: '0-3',
        pids_limit: 100,
        shm_size: '1g',
      });
    });

    it('--health-* and --no-healthcheck', () => {
      expect(
        bothForms(
          '--health-cmd "curl -f http://localhost/ || exit 1" --health-interval 30s --health-timeout 5s --health-retries 3 --health-start-period 10s --health-start-interval 2s',
          '--health-cmd="curl -f http://localhost/ || exit 1" --health-interval=30s --health-timeout=5s --health-retries=3 --health-start-period=10s --health-start-interval=2s',
        ).healthcheck,
      ).toEqual({
        test: ['CMD-SHELL', 'curl -f http://localhost/ || exit 1'],
        interval: '30s',
        timeout: '5s',
        retries: 3,
        start_period: '10s',
        start_interval: '2s',
      });
      expect(service('docker run --no-healthcheck nginx').healthcheck).toEqual({ disable: true });
    });

    it('--log-driver and --log-opt', () => {
      expect(
        bothForms(
          '--log-driver json-file --log-opt max-size=10m --log-opt max-file=3',
          '--log-driver=json-file --log-opt=max-size=10m --log-opt=max-file=3',
        ).logging,
      ).toEqual({ driver: 'json-file', options: { 'max-size': '10m', 'max-file': '3' } });
    });

    it('--ulimit and --sysctl', () => {
      expect(
        bothForms(
          '--ulimit nofile=1024:2048 --ulimit nproc=512 --sysctl net.core.somaxconn=1024',
          '--ulimit=nofile=1024:2048 --ulimit=nproc=512 --sysctl=net.core.somaxconn=1024',
        ),
      ).toMatchObject({
        ulimits: { nofile: { soft: 1024, hard: 2048 }, nproc: 512 },
        sysctls: { 'net.core.somaxconn': '1024' },
      });
    });

    it('--init, -i, -t, --interactive and --tty', () => {
      expect(bothForms('--init -i -t', '--init=true --interactive --tty')).toEqual({
        image: 'nginx',
        init: true,
        stdin_open: true,
        tty: true,
      });
    });

    it('--platform and --pull', () => {
      expect(bothForms('--platform linux/arm64 --pull always', '--platform=linux/arm64 --pull=always')).toMatchObject({
        platform: 'linux/arm64',
        pull_policy: 'always',
      });
    });

    it('--gpus', () => {
      expect(bothForms('--gpus all', '--gpus=all').gpus).toBe('all');
      expect(service('docker run --gpus \'"device=0,2"\' nginx').gpus).toEqual([{ device_ids: ['0', '2'] }]);
      expect(service('docker run --gpus count=2,capabilities=compute nginx').gpus).toEqual([
        { count: 2, capabilities: ['compute'] },
      ]);
    });

    it('other options with a Compose key', () => {
      expect(
        service(
          'docker run --read-only --security-opt no-new-privileges --group-add audio --stop-signal SIGINT --stop-timeout 30 --ipc host --pid=host --userns host --runtime runc --link db:database --mac-address 02:42:ac:11:00:02 --oom-score-adj -500 --storage-opt size=10G nginx',
        ),
      ).toMatchObject({
        read_only: true,
        security_opt: ['no-new-privileges'],
        group_add: ['audio'],
        stop_signal: 'SIGINT',
        stop_grace_period: '30s',
        ipc: 'host',
        pid: 'host',
        userns_mode: 'host',
        runtime: 'runc',
        external_links: ['db:database'],
        mac_address: '02:42:ac:11:00:02',
        oom_score_adj: -500,
        storage_opt: { size: '10G' },
      });
    });
  });

  it('notes options it leaves out', () => {
    const { compose, notes } = convert('docker run -d --rm -P --frobnicate=3 --blkio-weight 300 -q nginx');
    expect(compose.services).toEqual({ nginx: { image: 'nginx' } });
    expect(notes).toEqual([
      '-d is left out: run it with `docker compose up -d` instead.',
      '--rm is left out: Compose keeps containers until `docker compose down`.',
      '-P is left out: Compose has no equivalent; list the ports.',
      '--frobnicate is not supported and is left out.',
      '--blkio-weight is left out: this tool does not convert it.',
      '-q is left out: it only changes what docker run prints.',
    ]);
  });

  it('suggests the = form for an unknown option that may take a value', () => {
    expect(convert('docker run --frobnicate nginx').notes).toEqual([
      '--frobnicate is not supported and is left out. If it takes a value, write it as --frobnicate=value.',
    ]);
  });

  it('prefixes notes with the service when there are several', () => {
    expect(convert('docker run -d --name a nginx\ndocker run --rm redis').notes).toEqual([
      'a: -d is left out: run it with `docker compose up -d` instead.',
      'redis: --rm is left out: Compose keeps containers until `docker compose down`.',
    ]);
  });

  it('keeps variables as written and escapes plain dollar signs', () => {
    const { compose, notes, yaml } = convert(
      'docker run -e "DB_HOST=$DB_HOST" -e PORT=${PORT:-5432} -e \'PASSWORD=pa$$word\' -p "${HTTP_PORT}:80" nginx',
    );
    expect(yaml).toContain('- DB_HOST=$DB_HOST');
    expect(yaml).toContain('- PASSWORD=pa$$$$word');
    expect((compose.services as Record<string, Record<string, unknown>>).nginx.ports).toEqual(['${HTTP_PORT}:80']);
    expect(notes).toEqual([
      'Kept $DB_HOST, ${PORT:-5432}, ${HTTP_PORT} as written: Compose fills variables in from the environment or a .env file.',
      'A plain $ is written as $$, so Compose does not read it as a variable.',
    ]);
  });

  it('notes command substitutions and shell-only variables', () => {
    const { notes, yaml } = convert('docker run -e STAMP=$(date +%s) -e ARG=$1 -e HERE=$(pwd) nginx');
    expect(yaml).toContain('- STAMP=$$(date +%s)');
    expect(yaml).toContain('- ARG=$$1');
    expect(yaml).toContain('- HERE=${PWD}');
    expect(notes).toEqual([
      '$(date +%s) is not run: Compose cannot run commands, so it is kept as plain text.',
      '$1 is not a variable Compose can fill in, so it is kept as plain text ($$).',
      '$(pwd) is written as ${PWD}, the folder Compose is run from.',
      'A plain $ is written as $$, so Compose does not read it as a variable.',
    ]);
  });

  it('writes a full example that reads back as the same structure', () => {
    const input = [
      'docker run -d --name db --restart unless-stopped \\',
      '  -e POSTGRES_PASSWORD=example -v pgdata:/var/lib/postgresql/data \\',
      '  --network backend postgres:17',
      'docker run -d --name cache --network backend redis:7 redis-server --appendonly yes',
    ].join('\n');
    expect(convert(input).yaml).toBe(
      [
        'services:',
        '  db:',
        '    image: postgres:17',
        '    container_name: db',
        '    restart: unless-stopped',
        '    networks:',
        '      - backend',
        '    environment:',
        '      - POSTGRES_PASSWORD=example',
        '    volumes:',
        '      - pgdata:/var/lib/postgresql/data',
        '  cache:',
        '    image: redis:7',
        '    container_name: cache',
        '    command:',
        '      - redis-server',
        '      - --appendonly',
        '      - "yes"',
        '    networks:',
        '      - backend',
        'volumes:',
        '  pgdata:',
        '    name: pgdata',
        'networks:',
        '  backend:',
        '    external: true',
        '',
      ].join('\n'),
    );
  });
});

describe('splitCsv', () => {
  it('keeps commas inside double quotes', () => {
    expect(splitCsv('a=1,"b=2,3",c')).toEqual(['a=1', 'b=2,3', 'c']);
  });
});
