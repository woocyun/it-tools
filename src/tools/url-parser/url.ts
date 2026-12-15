// The basic URL parser of the WHATWG URL Standard (https://url.spec.whatwg.org),
// for absolute URLs: there is no base URL to resolve against. It does not use
// the global `URL`, which React Native implements only in part.

import { parseHost, serializeHost, type Host } from './host';
import {
  C0_CONTROL_SET,
  FRAGMENT_SET,
  PATH_SET,
  QUERY_SET,
  SPECIAL_QUERY_SET,
  USERINFO_SET,
  percentEncodeSet,
} from './percent-sets';

export type UrlRecord = {
  /** Lowercase, without the colon. */
  scheme: string;
  username: string;
  password: string;
  host: Host | null;
  /** `null` when there is none, or when it is the scheme's default. */
  port: number | null;
  /** Segments, or a single string for a URL with an opaque path such as `mailto:`. */
  path: string[] | string;
  query: string | null;
  fragment: string | null;
};

export type ParseFailureKind = 'missing-scheme' | 'missing-host' | 'host' | 'port';

export type ParseFailure = {
  ok: false;
  kind: ParseFailureKind;
  error: string;
  /** Whether the parser had read all of the input, so more typing could still fix it. */
  atEnd: boolean;
};

export type ParseResult = { ok: true; url: UrlRecord } | ParseFailure;

/** Default ports of the special schemes. `file` is special but has no port. */
const SPECIAL_SCHEMES: Readonly<Record<string, number | null>> = {
  ftp: 21,
  file: null,
  http: 80,
  https: 443,
  ws: 80,
  wss: 443,
};

export function isSpecialScheme(scheme: string): boolean {
  return Object.hasOwn(SPECIAL_SCHEMES, scheme);
}

/** The scheme's default port, or `null` if it has none. */
export function defaultPort(scheme: string): number | null {
  return SPECIAL_SCHEMES[scheme] ?? null;
}

type State =
  | 'scheme start'
  | 'scheme'
  | 'special authority slashes'
  | 'special authority ignore slashes'
  | 'path or authority'
  | 'authority'
  | 'host'
  | 'port'
  | 'file'
  | 'file slash'
  | 'file host'
  | 'path start'
  | 'path'
  | 'opaque path'
  | 'query'
  | 'fragment';

const ALPHA = /^[A-Za-z]$/;
const SCHEME_CHAR = /^[A-Za-z0-9+\-.]$/;
const DIGIT = /^[0-9]$/;

function isWindowsDriveLetter(text: string, normalizedOnly = false): boolean {
  return text.length === 2 && ALPHA.test(text[0]) && (text[1] === ':' || (!normalizedOnly && text[1] === '|'));
}

function isSingleDot(segment: string): boolean {
  return segment === '.' || segment.toLowerCase() === '%2e';
}

function isDoubleDot(segment: string): boolean {
  return ['..', '.%2e', '%2e.', '%2e%2e'].includes(segment.toLowerCase());
}

/** Removes leading and trailing spaces and C0 controls, and every tab and newline. */
function preprocess(input: string): string {
  return input.replace(/^[\u0000- ]+|[\u0000- ]+$/g, '').replace(/[\t\n\r]/g, '');
}

/** Parses an absolute URL as the URL Standard's basic URL parser does. */
export function parseUrl(input: string): ParseResult {
  const chars = Array.from(preprocess(input));
  const url: UrlRecord = {
    scheme: '',
    username: '',
    password: '',
    host: null,
    port: null,
    path: [],
    query: null,
    fragment: null,
  };
  let state: State = 'scheme start';
  let buffer = '';
  let atSignSeen = false;
  let insideBrackets = false;
  let passwordTokenSeen = false;
  let pointer = 0;

  const special = () => isSpecialScheme(url.scheme);
  const remaining = (offset: number) => chars[pointer + offset];
  const failure = (kind: ParseFailureKind, error: string, atEnd = pointer >= chars.length): ParseFailure => ({
    ok: false,
    kind,
    error,
    atEnd,
  });
  const segments = () => url.path as string[];
  const shortenPath = () => {
    const path = segments();
    if (url.scheme === 'file' && path.length === 1 && isWindowsDriveLetter(path[0], true)) return;
    path.pop();
  };

  for (;;) {
    // `undefined` stands for the end of the input.
    const c: string | undefined = chars[pointer];
    switch (state) {
      case 'scheme start':
        if (c !== undefined && ALPHA.test(c)) {
          buffer += c.toLowerCase();
          state = 'scheme';
        } else {
          return failure('missing-scheme', 'The URL does not start with a scheme.');
        }
        break;

      case 'scheme':
        if (c !== undefined && SCHEME_CHAR.test(c)) {
          buffer += c.toLowerCase();
        } else if (c === ':') {
          url.scheme = buffer;
          buffer = '';
          if (url.scheme === 'file') {
            state = 'file';
          } else if (special()) {
            state = 'special authority slashes';
          } else if (remaining(1) === '/') {
            state = 'path or authority';
            pointer += 1;
          } else {
            url.path = '';
            state = 'opaque path';
          }
        } else {
          return failure('missing-scheme', 'The URL does not start with a scheme.');
        }
        break;

      case 'special authority slashes':
        if (c === '/' && remaining(1) === '/') {
          state = 'special authority ignore slashes';
          pointer += 1;
        } else {
          state = 'special authority ignore slashes';
          pointer -= 1;
        }
        break;

      case 'special authority ignore slashes':
        if (c !== '/' && c !== '\\') {
          state = 'authority';
          pointer -= 1;
        }
        break;

      case 'path or authority':
        if (c === '/') {
          state = 'authority';
        } else {
          state = 'path';
          pointer -= 1;
        }
        break;

      case 'authority':
        if (c === '@') {
          if (atSignSeen) buffer = `%40${buffer}`;
          atSignSeen = true;
          for (const char of buffer) {
            if (char === ':' && !passwordTokenSeen) {
              passwordTokenSeen = true;
              continue;
            }
            const encoded = percentEncodeSet(char, USERINFO_SET);
            if (passwordTokenSeen) url.password += encoded;
            else url.username += encoded;
          }
          buffer = '';
        } else if (c === undefined || c === '/' || c === '?' || c === '#' || (special() && c === '\\')) {
          if (atSignSeen && buffer === '') {
            return failure('missing-host', 'There is no host name after the @.');
          }
          pointer -= Array.from(buffer).length + 1;
          buffer = '';
          state = 'host';
        } else {
          buffer += c;
        }
        break;

      case 'host':
        if (c === ':' && !insideBrackets) {
          if (buffer === '') return failure('missing-host', 'There is no host name before the port.');
          const host = parseHost(buffer, !special());
          if (!host.ok) return failure('host', host.error);
          url.host = host.host;
          buffer = '';
          state = 'port';
        } else if (c === undefined || c === '/' || c === '?' || c === '#' || (special() && c === '\\')) {
          pointer -= 1;
          if (special() && buffer === '') {
            const error = c === undefined ? 'The URL has no host name yet.' : `There is no host name before "${c}".`;
            return failure('missing-host', error, c === undefined);
          }
          const host = parseHost(buffer, !special());
          if (!host.ok) return failure('host', host.error, c === undefined);
          url.host = host.host;
          buffer = '';
          state = 'path start';
        } else {
          if (c === '[') insideBrackets = true;
          if (c === ']') insideBrackets = false;
          buffer += c;
        }
        break;

      case 'port':
        if (c !== undefined && DIGIT.test(c)) {
          buffer += c;
        } else if (c === undefined || c === '/' || c === '?' || c === '#' || (special() && c === '\\')) {
          if (buffer !== '') {
            const digits = buffer.replace(/^0+(?=[0-9])/, '');
            const port = digits.length > 5 ? Infinity : parseInt(digits, 10);
            if (port > 65535) return failure('port', `The port ${buffer} is over 65535.`);
            url.port = port === defaultPort(url.scheme) ? null : port;
            buffer = '';
          }
          state = 'path start';
          pointer -= 1;
        } else {
          return failure('port', `The port can only be digits, and "${c}" is not one.`);
        }
        break;

      case 'file':
        url.scheme = 'file';
        url.host = { type: 'empty' };
        if (c === '/' || c === '\\') {
          state = 'file slash';
        } else {
          state = 'path';
          pointer -= 1;
        }
        break;

      case 'file slash':
        if (c === '/' || c === '\\') {
          state = 'file host';
        } else {
          state = 'path';
          pointer -= 1;
        }
        break;

      case 'file host':
        if (c === undefined || c === '/' || c === '\\' || c === '?' || c === '#') {
          pointer -= 1;
          if (isWindowsDriveLetter(buffer)) {
            // A drive letter such as C: is the start of the path, not a host.
            // The buffer carries over into the path state.
            state = 'path';
          } else if (buffer === '') {
            url.host = { type: 'empty' };
            state = 'path start';
          } else {
            const host = parseHost(buffer, false);
            if (!host.ok) return failure('host', host.error, c === undefined);
            const isLocalhost = host.host.type === 'domain' && host.host.ascii === 'localhost';
            url.host = isLocalhost ? { type: 'empty' } : host.host;
            buffer = '';
            state = 'path start';
          }
        } else {
          buffer += c;
        }
        break;

      case 'path start':
        if (special()) {
          state = 'path';
          if (c !== '/' && c !== '\\') pointer -= 1;
        } else if (c === '?') {
          url.query = '';
          state = 'query';
        } else if (c === '#') {
          url.fragment = '';
          state = 'fragment';
        } else if (c !== undefined) {
          state = 'path';
          if (c !== '/') pointer -= 1;
        }
        break;

      case 'path': {
        const slash = c === '/' || (special() && c === '\\');
        if (c === undefined || slash || c === '?' || c === '#') {
          if (isDoubleDot(buffer)) {
            shortenPath();
            if (!slash) segments().push('');
          } else if (isSingleDot(buffer) && !slash) {
            segments().push('');
          } else if (!isSingleDot(buffer)) {
            if (url.scheme === 'file' && segments().length === 0 && isWindowsDriveLetter(buffer)) {
              buffer = `${buffer[0]}:`;
            }
            segments().push(buffer);
          }
          buffer = '';
          if (c === '?') {
            url.query = '';
            state = 'query';
          } else if (c === '#') {
            url.fragment = '';
            state = 'fragment';
          }
        } else {
          buffer += percentEncodeSet(c, PATH_SET);
        }
        break;
      }

      case 'opaque path':
        if (c === '?') {
          url.query = '';
          state = 'query';
        } else if (c === '#') {
          url.fragment = '';
          state = 'fragment';
        } else if (c === ' ') {
          // A space right before the query or fragment is escaped, so it
          // survives being read back.
          const next = remaining(1);
          url.path += next === '?' || next === '#' ? '%20' : ' ';
        } else if (c !== undefined) {
          url.path += percentEncodeSet(c, C0_CONTROL_SET);
        }
        break;

      case 'query':
        if (c === undefined || c === '#') {
          url.query += percentEncodeSet(buffer, special() ? SPECIAL_QUERY_SET : QUERY_SET);
          buffer = '';
          if (c === '#') {
            url.fragment = '';
            state = 'fragment';
          }
        } else {
          buffer += c;
        }
        break;

      case 'fragment':
        if (c !== undefined) url.fragment += percentEncodeSet(c, FRAGMENT_SET);
        break;
    }

    if (pointer >= chars.length) break;
    pointer += 1;
  }

  return { ok: true, url };
}

/** The path as the `pathname` of a URL gives it. */
export function serializePath(url: UrlRecord): string {
  if (typeof url.path === 'string') return url.path;
  return url.path.map((segment) => `/${segment}`).join('');
}

/** The URL as text, as `href` gives it. `unicodeHost` writes the host with its Punycode labels decoded. */
export function serializeUrl(url: UrlRecord, unicodeHost = false): string {
  let output = `${url.scheme}:`;
  if (url.host !== null) {
    output += '//';
    if (url.username !== '' || url.password !== '') {
      output += url.username;
      if (url.password !== '') output += `:${url.password}`;
      output += '@';
    }
    output += serializeHost(url.host, unicodeHost);
    if (url.port !== null) output += `:${url.port}`;
  } else if (typeof url.path !== 'string' && url.path.length > 1 && url.path[0] === '') {
    // Without it, a path starting with an empty segment would read as a host.
    output += '/.';
  }
  output += serializePath(url);
  if (url.query !== null) output += `?${url.query}`;
  if (url.fragment !== null) output += `#${url.fragment}`;
  return output;
}

/**
 * The origin, as `origin` gives it: scheme, host and port for http, https,
 * ws, wss and ftp, and for a blob URL the origin of the URL inside it.
 * Every other URL has an opaque origin, written `null`. `unicodeHost` is as
 * for `serializeUrl`.
 */
export function serializeOrigin(url: UrlRecord, unicodeHost = false): string {
  if (url.scheme === 'blob') {
    const inner = parseUrl(serializePath(url));
    if (inner.ok && (inner.url.scheme === 'http' || inner.url.scheme === 'https')) {
      return serializeOrigin(inner.url, unicodeHost);
    }
    return 'null';
  }
  if (!['ftp', 'http', 'https', 'ws', 'wss'].includes(url.scheme) || url.host === null) return 'null';
  const port = url.port === null ? '' : `:${url.port}`;
  return `${url.scheme}://${serializeHost(url.host, unicodeHost)}${port}`;
}
