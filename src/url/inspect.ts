// Splits a URL into the parts and parameters that the tools show.

import { percentDecodeLenient } from '@/encoding/percent';

import { serializeHost, type Host } from './host';
import { defaultPort, parseUrl, serializeOrigin, serializePath, serializeUrl, type ParseResult, type UrlRecord } from './url';

/** A part of a URL as written, and with its percent escapes decoded. */
export type Escaped = { raw: string; decoded: string };

export type HostParts = {
  type: Host['type'];
  /** The host name as it appears in the URL, or `null` if it cannot be worked out with certainty. */
  ascii: string | null;
  /** The host name with its Punycode decoded, when that differs from `ascii`. */
  unicode: string | null;
};

export type QueryParam = { name: string; value: string };

export type UrlParts = {
  /** The whole URL, normalized. */
  href: string;
  scheme: string;
  username: Escaped;
  password: Escaped;
  /** `null` for a URL without a host, such as `mailto:`. */
  host: HostParts | null;
  /** `null` when there is no port and the scheme has no default. */
  port: { value: number; isDefault: boolean } | null;
  path: Escaped;
  /** Without the `?`. `null` when the URL has no `?`; empty when it has one with nothing after it. */
  query: string | null;
  params: QueryParam[];
  /** Without the `#`. `null` when the URL has no `#`. */
  fragment: Escaped | null;
  /** `null` for an opaque origin. */
  origin: string | null;
};

export type Inspection =
  | { status: 'empty' }
  | { status: 'incomplete'; message: string }
  | { status: 'invalid'; message: string }
  | {
      status: 'parsed';
      /** Whether `https://` was put in front of the text, which had no scheme. */
      assumedScheme: boolean;
      parts: UrlParts;
    };

/** The start of `http://` or `https://`, typed so far. */
const SCHEME_PREFIX = /^https?:?\/?\/?$/i;

/**
 * A host name and port with no scheme in front, such as `example.com:8080`
 * or `localhost:8081/path`. The URL Standard reads `example.com` there as a
 * scheme, which is rarely what is meant. A scheme has no dots in practice,
 * apart from reversed domain names, which are not followed by digits.
 */
function isHostAndPort(text: string): boolean {
  const match = /^([^:/?#@[\]]+):(?:[0-9]|[/?#]|$)/.exec(text);
  if (!match) return false;
  const name = match[1].toLowerCase();
  return name.includes('.') || name === 'localhost';
}

function escaped(raw: string): Escaped {
  return { raw, decoded: percentDecodeLenient(raw) };
}

/** Name and value pairs of a query, read as an HTML form writes them: `+` is a space. */
export function parseQuery(query: string): QueryParam[] {
  const params: QueryParam[] = [];
  for (const pair of query.split('&')) {
    if (pair === '') continue;
    const equals = pair.indexOf('=');
    const name = equals === -1 ? pair : pair.slice(0, equals);
    const value = equals === -1 ? '' : pair.slice(equals + 1);
    params.push({ name: percentDecodeLenient(name, true), value: percentDecodeLenient(value, true) });
  }
  return params;
}

function hostParts(host: Host): HostParts {
  if (host.type !== 'domain') return { type: host.type, ascii: serializeHost(host), unicode: null };
  return {
    type: 'domain',
    ascii: host.certain ? host.ascii : null,
    unicode: !host.certain || host.unicode !== host.ascii ? host.unicode : null,
  };
}

function partsOf(url: UrlRecord): UrlParts {
  const port = url.port ?? defaultPort(url.scheme);
  // A host whose ASCII form is uncertain is shown as typed, here too.
  const uncertain = url.host?.type === 'domain' && !url.host.certain;
  const origin = serializeOrigin(url, uncertain);
  return {
    href: serializeUrl(url, uncertain),
    scheme: url.scheme,
    username: escaped(url.username),
    password: escaped(url.password),
    host: url.host === null ? null : hostParts(url.host),
    port: port === null ? null : { value: port, isDefault: url.port === null },
    path: escaped(serializePath(url)),
    query: url.query,
    params: url.query === null ? [] : parseQuery(url.query),
    fragment: url.fragment === null ? null : escaped(url.fragment),
    origin: origin === 'null' ? null : origin,
  };
}

function inspectResult(result: ParseResult, assumedScheme: boolean): Inspection {
  if (result.ok) return { status: 'parsed', assumedScheme, parts: partsOf(result.url) };
  const unfinished =
    result.atEnd && (result.kind === 'missing-host' || (result.kind === 'host' && result.error.includes('no closing ]')));
  return { status: unfinished ? 'incomplete' : 'invalid', message: result.error };
}

/**
 * Parses the text of the field. Whitespace around it is ignored, and text
 * without a scheme is read as an https URL.
 */
export function inspectUrl(input: string): Inspection {
  const text = input.trim();
  if (text === '') return { status: 'empty' };
  if (text.length >= 4 && SCHEME_PREFIX.test(text)) {
    return { status: 'incomplete', message: 'The URL has no host name yet.' };
  }

  const direct = parseUrl(text);
  const hostAndPort = isHostAndPort(text);
  if (!hostAndPort && (direct.ok || direct.kind !== 'missing-scheme')) return inspectResult(direct, false);

  const assumed = parseUrl(text.startsWith('//') ? `https:${text}` : `https://${text}`);
  if (!assumed.ok && !direct.ok && !hostAndPort) {
    return { status: 'invalid', message: `${assumed.error} The text was read as an https URL, as it has no scheme.` };
  }
  return inspectResult(assumed, true);
}
