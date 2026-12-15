// Unwraps links that email security services rewrite so that a click goes
// through their scanner first. Everything here works on the text alone: no
// link is opened or fetched.

import { base64ToBytes } from '@/encoding/base64';
import { percentDecodeLenient } from '@/encoding/percent';
import { utf8DecodeLenient } from '@/encoding/utf8';
import { parseUrl, type UrlRecord } from '@/url/url';

export type WrapperFormat = 'safe-links' | 'proofpoint-v1' | 'proofpoint-v2' | 'proofpoint-v3' | 'google';

export const FORMAT_NAMES: Readonly<Record<WrapperFormat, string>> = {
  'safe-links': 'Microsoft Defender Safe Links',
  'proofpoint-v1': 'Proofpoint URL Defense v1',
  'proofpoint-v2': 'Proofpoint URL Defense v2',
  'proofpoint-v3': 'Proofpoint URL Defense v3',
  google: 'Google redirect',
};

/** A value the wrapper carries besides the destination, shown as written apart from percent escapes. */
export type ExtraParam = {
  name: string;
  value: string;
  /** What the value is, in a sentence. */
  note: string;
};

export type UnwrapStep = {
  format: WrapperFormat;
  /** The host of the wrapping link, such as `nam12.safelinks.protection.outlook.com`. */
  host: string;
  /** The link that this step unwrapped. */
  input: string;
  /** The link inside it. */
  output: string;
  params: ExtraParam[];
  /** Email addresses found in Safe Links' `data` value. */
  addresses: string[];
};

export type UnwrapResult =
  | { status: 'empty' }
  | { status: 'unrecognized'; message: string }
  /** A wrapped link that lacks what is needed to unwrap it. `steps` are the layers unwrapped before it. */
  | { status: 'malformed'; message: string; format: WrapperFormat; steps: UnwrapStep[] }
  | { status: 'unwrapped'; steps: UnwrapStep[]; url: string };

/** More layers than any real link has; stops a loop on crafted input. */
export const MAX_LAYERS = 10;

const SAFE_LINKS_HOST = /^(?:[a-z0-9-]+\.)*safelinks\.protection\.(?:outlook\.com|office365\.us)$/;
const PROOFPOINT_HOST = /^(?:www\.)?urldefense(?:\.proofpoint)?\.com$/;
const GOOGLE_HOST = /^(?:www\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/;

/**
 * Removes what email clients put around and inside a pasted link: whitespace
 * (including the line breaks of a link wrapped in a plain text email), angle
 * brackets and quotes around it.
 */
export function cleanLink(input: string): string {
  let text = input.replace(/\s+/g, '');
  for (;;) {
    const match = /^(?:<(.*)>|"(.*)"|'(.*)'|\((.*)\)|\[(.*)\])$/.exec(text);
    if (!match) break;
    text = match.slice(1).find((part) => part !== undefined) ?? '';
  }
  // A link copied from HTML source can have its `&` escaped.
  return text.replace(/&amp;/gi, '&');
}

type RawParam = { name: string; value: string };

/** The query's name and value pairs, with names decoded and values as written. */
function rawParams(query: string | null): RawParam[] {
  if (!query) return [];
  const params: RawParam[] = [];
  for (const pair of query.split('&')) {
    if (pair === '') continue;
    const equals = pair.indexOf('=');
    params.push({
      name: percentDecodeLenient(equals === -1 ? pair : pair.slice(0, equals), true),
      value: equals === -1 ? '' : pair.slice(equals + 1),
    });
  }
  return params;
}

function hostName(url: UrlRecord): string | null {
  return url.host?.type === 'domain' ? url.host.ascii.toLowerCase() : null;
}

function parseLink(text: string): UrlRecord | null {
  const direct = parseUrl(text);
  if (direct.ok) return direct.url;
  if (direct.kind !== 'missing-scheme') return null;
  const assumed = parseUrl(`https://${text}`);
  return assumed.ok ? assumed.url : null;
}

function pathOf(url: UrlRecord): string {
  return typeof url.path === 'string' ? url.path : `/${url.path.join('/')}`;
}

/** Which wrapper the link is, if any. */
export function detectFormat(text: string): { format: WrapperFormat; host: string; url: UrlRecord } | null {
  const url = parseLink(text);
  if (!url || (url.scheme !== 'https' && url.scheme !== 'http')) return null;
  const host = hostName(url);
  if (host === null) return null;
  const path = pathOf(url);
  if (SAFE_LINKS_HOST.test(host)) return { format: 'safe-links', host, url };
  if (PROOFPOINT_HOST.test(host)) {
    if (/^\/v1\/url\/?$/.test(path)) return { format: 'proofpoint-v1', host, url };
    if (/^\/v2\/url\/?$/.test(path)) return { format: 'proofpoint-v2', host, url };
    if (path.startsWith('/v3/')) return { format: 'proofpoint-v3', host, url };
    return null;
  }
  if (GOOGLE_HOST.test(host) && path === '/url') return { format: 'google', host, url };
  return null;
}

class MalformedLink extends Error {}

const SAFE_LINKS_NOTES: Readonly<Record<string, string>> = {
  data:
    'Not documented by Microsoft. Fields separated by |: usually a format version, the recipient\'s address, IDs of the message and of the organization (tenant), a timestamp and a Base64 note about the app that sent the click.',
  sdata: 'A signature, so that Microsoft can tell whether the link was changed.',
  reserved: 'Reserved by Microsoft, usually 0.',
};

const PROOFPOINT_NOTE =
  'Proofpoint\'s own data, not publicly documented: it identifies the customer, the recipient and the message, mostly as hashes, and signs the link.';

const GOOGLE_NOTES: Readonly<Record<string, string>> = {
  sa: 'Where the click came from, as a short code.',
  source: 'The Google product that made the link.',
  ust: 'When the link was made, in microseconds since 1970.',
  usg: 'A signature, so that Google can tell whether the link was changed.',
};

function extraParams(params: RawParam[], skip: string, note: (name: string) => string, plusAsSpace: boolean): ExtraParam[] {
  return params
    .filter((param) => param.name !== skip)
    .map((param) => ({ name: param.name, value: percentDecodeLenient(param.value, plusAsSpace), note: note(param.name) }));
}

function findParam(params: RawParam[], names: readonly string[]): RawParam | undefined {
  for (const name of names) {
    const found = params.find((param) => param.name === name);
    if (found) return found;
  }
  return undefined;
}

const EMAIL = /[^\s|@<>"]+@[^\s|@<>"]+\.[^\s|@<>"]+/g;

function unwrapSafeLinks(url: UrlRecord): Omit<UnwrapStep, 'format' | 'host' | 'input'> {
  const params = rawParams(url.query);
  const target = params.find((param) => param.name.toLowerCase() === 'url');
  if (!target) throw new MalformedLink('This Safe Link has no url parameter, so the original link is missing. It may have been cut off.');
  const output = percentDecodeLenient(target.value, true).trim();
  if (output === '') throw new MalformedLink('The url parameter of this Safe Link is empty.');
  const extra = extraParams(params, target.name, (name) => SAFE_LINKS_NOTES[name.toLowerCase()] ?? 'Not a parameter Safe Links is known to use.', true);
  const data = extra.find((param) => param.name.toLowerCase() === 'data');
  const addresses = data ? Array.from(new Set(data.value.match(EMAIL) ?? [])) : [];
  return { output, params: extra, addresses };
}

function unwrapProofpointV1(url: UrlRecord): Omit<UnwrapStep, 'format' | 'host' | 'input'> {
  const params = rawParams(url.query);
  const target = params.find((param) => param.name === 'u');
  if (!target || target.value === '') {
    throw new MalformedLink('This Proofpoint v1 link has no u parameter, so the original link is missing. It may have been cut off.');
  }
  return {
    output: percentDecodeLenient(target.value).trim(),
    params: extraParams(params, 'u', () => PROOFPOINT_NOTE, false),
    addresses: [],
  };
}

function unwrapProofpointV2(url: UrlRecord): Omit<UnwrapStep, 'format' | 'host' | 'input'> {
  const params = rawParams(url.query);
  const target = params.find((param) => param.name === 'u');
  if (!target || target.value === '') {
    throw new MalformedLink('This Proofpoint v2 link has no u parameter, so the original link is missing. It may have been cut off.');
  }
  // v2 writes a percent escape as `-XX` and a slash as `_`.
  const escaped = target.value.replace(/-/g, '%').replace(/_/g, '/');
  return {
    output: percentDecodeLenient(escaped).trim(),
    params: extraParams(params, 'u', () => PROOFPOINT_NOTE, false),
    addresses: [],
  };
}

/** Run lengths of `**x` markers: `A` stands for 2 characters, `B` for 3, up to `_` for 65. */
const RUN_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * v3 links look like `https://urldefense.com/v3/__<link>__;<Base64>!!<data>`.
 * Characters that Proofpoint takes out of the link are replaced by `*`, or by
 * `**x` for a run of them, and kept in order in the Base64 after `__;`.
 */
function unwrapProofpointV3(text: string): Omit<UnwrapStep, 'format' | 'host' | 'input'> {
  const start = text.indexOf('/v3/__');
  if (start === -1) throw new MalformedLink('This Proofpoint v3 link does not have __ after /v3/, where the original link starts.');
  const rest = text.slice(start + '/v3/__'.length);
  const end = rest.indexOf('__;');
  if (end === -1) {
    throw new MalformedLink('This Proofpoint v3 link has no __; marking where the original link ends. It may have been cut off.');
  }
  if (end === 0) throw new MalformedLink('The original link in this Proofpoint v3 link is empty.');
  const link = percentDecodeLenient(rest.slice(0, end));
  const tail = rest.slice(end + 3);
  const bang = tail.indexOf('!');
  const encoded = bang === -1 ? tail : tail.slice(0, bang);
  const signature = bang === -1 ? '' : tail.slice(bang).replace(/^!+/, '').replace(/\$$/, '');

  let replaced: string[] = [];
  if (encoded !== '') {
    const decoded = base64ToBytes(encoded);
    if (!decoded.ok) throw new MalformedLink('The characters after __; in this Proofpoint v3 link are not valid Base64.');
    replaced = Array.from(utf8DecodeLenient(decoded.bytes));
  }

  let next = 0;
  let output = '';
  for (let index = 0; index < link.length; index++) {
    if (link[index] !== '*') {
      output += link[index];
      continue;
    }
    let count = 1;
    if (link[index + 1] === '*' && index + 2 < link.length) {
      const run = RUN_LETTERS.indexOf(link[index + 2]);
      if (run === -1) throw new MalformedLink(`This Proofpoint v3 link has an unknown run marker **${link[index + 2]}.`);
      count = run + 2;
      index += 2;
    }
    if (next + count > replaced.length) {
      throw new MalformedLink(
        'This Proofpoint v3 link has more * markers than characters stored after __;, so part of the original link is missing.',
      );
    }
    output += replaced.slice(next, next + count).join('');
    next += count;
  }

  return {
    output: output.trim(),
    params: signature === '' ? [] : [{ name: 'After !!', value: signature, note: PROOFPOINT_NOTE }],
    addresses: [],
  };
}

function unwrapGoogle(url: UrlRecord): Omit<UnwrapStep, 'format' | 'host' | 'input'> {
  const params = rawParams(url.query);
  const target = findParam(params, ['q', 'url']);
  if (!target || target.value === '') {
    throw new MalformedLink('This Google redirect has no q or url parameter, so the original link is missing.');
  }
  return {
    output: percentDecodeLenient(target.value, true).trim(),
    params: extraParams(params, target.name, (name) => GOOGLE_NOTES[name] ?? 'Other data added by Google.', true),
    addresses: [],
  };
}

/** Unwraps a rewritten link layer by layer, until what is left is not a wrapper. */
export function unwrapLink(input: string): UnwrapResult {
  let text = cleanLink(input);
  if (text === '') return { status: 'empty' };

  const steps: UnwrapStep[] = [];
  for (;;) {
    const detected = detectFormat(text);
    if (!detected) break;
    if (steps.length === MAX_LAYERS) {
      return {
        status: 'malformed',
        format: detected.format,
        steps,
        message: `The link is wrapped more than ${MAX_LAYERS} times, which no real link is. Unwrapping stopped there.`,
      };
    }
    try {
      const { format, host, url } = detected;
      const inner =
        format === 'safe-links'
          ? unwrapSafeLinks(url)
          : format === 'proofpoint-v1'
            ? unwrapProofpointV1(url)
            : format === 'proofpoint-v2'
              ? unwrapProofpointV2(url)
              : format === 'proofpoint-v3'
                ? unwrapProofpointV3(text)
                : unwrapGoogle(url);
      steps.push({ format, host, input: text, ...inner });
      text = inner.output;
    } catch (error) {
      if (!(error instanceof MalformedLink)) throw error;
      return { status: 'malformed', format: detected.format, steps, message: error.message };
    }
  }

  if (steps.length === 0) {
    return {
      status: 'unrecognized',
      message:
        'This is not a link rewritten by Microsoft Safe Links, Proofpoint URL Defense or a Google redirect, so there is nothing to unwrap.',
    };
  }
  return { status: 'unwrapped', steps, url: text };
}
