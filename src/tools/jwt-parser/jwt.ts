import { base64ToBytes } from '@/encoding/base64';
import { utf8Decode } from '@/encoding/utf8';
import { parseJson, type JsonNode, type JsonObject } from '@/json/parse';
import { printJson } from '@/json/print';

/** Short names for the header parameters most tokens use (RFC 7515, RFC 7516). */
const HEADER_LABELS: Readonly<Record<string, string>> = {
  alg: 'Algorithm',
  typ: 'Type',
  kid: 'Key ID',
  cty: 'Content type',
  enc: 'Encryption',
};

/** Short names for the registered claims (RFC 7519, section 4.1). */
const PAYLOAD_LABELS: Readonly<Record<string, string>> = {
  iss: 'Issuer',
  sub: 'Subject',
  aud: 'Audience',
  exp: 'Expires',
  nbf: 'Not before',
  iat: 'Issued at',
  jti: 'JWT ID',
};

/** Claims whose value is a time, in seconds since 1970 (a NumericDate). */
const TIME_CLAIMS = new Set(['exp', 'nbf', 'iat']);

/** The furthest a JavaScript date reaches from 1970, in milliseconds. */
const MAX_DATE_MS = 8.64e15;

export type ClaimTime =
  /** `seconds` since 1970, UTC, as a number; the claim's text keeps all its digits. */
  { ok: true; seconds: number }
  | { ok: false; reason: string };

export type ValueType = 'string' | 'number' | 'boolean' | 'null' | 'object' | 'array';

export type Claim = {
  /** The name as it is in the token, such as `exp`. */
  name: string;
  /** A readable name for a registered claim or common header parameter, or null. */
  label: string | null;
  /**
   * The value as text to show and copy: a string without its quotes, a number
   * with every digit it was written with, or an object or array as indented
   * JSON.
   */
  value: string;
  type: ValueType;
  /** Set for `exp`, `nbf` and `iat` in the payload. */
  time: ClaimTime | null;
};

export type DecodedPart = {
  claims: Claim[];
  /** The whole part as indented JSON. */
  json: string;
};

export type JwtResult =
  | {
      kind: 'signed';
      header: DecodedPart;
      payload: DecodedPart;
      /** The signature as it is in the token, in Base64url. Empty for an unsecured token. */
      signature: string;
      /** The header's `alg`, or null if it has none or it is not a string. */
      algorithm: string | null;
    }
  /** An encrypted token (JWE): only its header can be read without the key. */
  | { kind: 'encrypted'; header: DecodedPart }
  | { kind: 'error'; message: string };

/**
 * Reads a JSON Web Token: either a signed one (JWS, three parts) or an
 * encrypted one (JWE, five parts), in the compact form with dots.
 *
 * Nothing is verified. A leading `Bearer ` and any whitespace or line breaks
 * are ignored, since a token cannot contain them. Returns null when there is
 * nothing but whitespace.
 */
export function parseJwt(input: string): JwtResult | null {
  const token = input.replace(/^\s*bearer\s+/i, '').replace(/\s+/g, '');
  if (token === '') return null;

  const parts = token.split('.');
  if (parts.length !== 3 && parts.length !== 5) {
    return error(
      `A JSON Web Token has three parts separated by dots, or five if it is encrypted. This has ${countWord(parts.length)}.`,
    );
  }

  // Report the first part that is not Base64url, wherever it is.
  const names = parts.length === 3 ? ['header', 'payload', 'signature'] : ENCRYPTED_PARTS;
  let offset = 0;
  for (let index = 0; index < parts.length; index++) {
    const problem = base64UrlProblem(parts[index], offset);
    if (problem) return error(`The ${names[index]} is not Base64url: ${problem}`);
    offset += parts[index].length + 1;
  }

  const header = decodePart(parts[0], 'header', HEADER_LABELS, false);
  if ('error' in header) return error(header.error);

  if (parts.length === 5) return { kind: 'encrypted', header };

  const payload = decodePart(parts[1], 'payload', PAYLOAD_LABELS, true);
  if ('error' in payload) return error(payload.error);

  const alg = header.claims.find((claim) => claim.name === 'alg');
  const algorithm = alg?.type === 'string' ? alg.value : null;
  return { kind: 'signed', header, payload, signature: parts[2], algorithm };
}

const ENCRYPTED_PARTS = ['header', 'encrypted key', 'initialization vector', 'ciphertext', 'authentication tag'];

function error(message: string): JwtResult {
  return { kind: 'error', message };
}

function countWord(count: number): string {
  return ['none', 'one', 'two', 'three', 'four', 'five', 'six'][count] ?? String(count);
}

/** Why `part` is not unpadded Base64url, or null if it is. `offset` is where it starts in the token. */
function base64UrlProblem(part: string, offset: number): string | null {
  const bad = /[^A-Za-z0-9_-]/u.exec(part);
  if (bad) {
    const character = bad[0];
    const position = `at position ${offset + bad.index + 1}`;
    if (character === '=') return `it ends with "=" padding ${position}, which a token leaves out.`;
    if (character === '+' || character === '/') {
      return `"${character}" ${position} is standard Base64. A token uses "-" and "_" in place of "+" and "/".`;
    }
    const shown = /[\p{C}\p{Z}]/u.test(character)
      ? `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`
      : `"${character}"`;
    return `${shown} ${position} is not a Base64url character.`;
  }
  if (part.length % 4 === 1) return 'its length is one character too long or too short.';
  return null;
}

function decodePart(
  part: string,
  name: 'header' | 'payload',
  labels: Readonly<Record<string, string>>,
  times: boolean,
): DecodedPart | { error: string } {
  const capitalized = name === 'header' ? 'The header' : 'The payload';
  if (part === '') return { error: `${capitalized} is empty.` };

  const decoded = base64ToBytes(part);
  if (!decoded.ok) return { error: `${capitalized} is not Base64url.` };
  const text = utf8Decode(decoded.bytes);
  if (text === null) return { error: `${capitalized} is not UTF-8 text.` };

  const parsed = parseJson(text);
  if (!parsed.ok) {
    const { line, column, message } = parsed.error;
    const where = line === 1 ? `column ${column}` : `line ${line}, column ${column}`;
    return { error: `${capitalized} is not valid JSON. At ${where}: ${message}` };
  }
  if (parsed.node === null) return { error: `${capitalized} is empty.` };
  if (typeof parsed.node === 'string' || parsed.node.type !== 'object') {
    return { error: `${capitalized} is JSON, but ${A_TYPE[typeOf(parsed.node)]}, not an object.` };
  }

  return { claims: claimsOf(parsed.node, labels, times), json: printNode(parsed.node) };
}

const A_TYPE: Readonly<Record<ValueType, string>> = {
  string: 'a string',
  number: 'a number',
  boolean: 'true or false',
  null: 'null',
  object: 'an object',
  array: 'an array',
};

function typeOf(node: JsonNode): ValueType {
  if (typeof node !== 'string') return node.type;
  if (node.startsWith('"')) return 'string';
  if (node === 'true' || node === 'false') return 'boolean';
  if (node === 'null') return 'null';
  return 'number';
}

function claimsOf(object: JsonObject, labels: Readonly<Record<string, string>>, times: boolean): Claim[] {
  return object.keys.map((key, index) => {
    const name = JSON.parse(key) as string;
    const node = object.values[index];
    const label = Object.prototype.hasOwnProperty.call(labels, name) ? labels[name] : null;
    const type = typeOf(node);
    return {
      name,
      label,
      value: valueText(node),
      type,
      time: times && TIME_CLAIMS.has(name) ? timeOf(node, type) : null,
    };
  });
}

/** Strings lose their quotes and escapes; everything else stays as written. */
function valueText(node: JsonNode): string {
  if (typeof node !== 'string') return printNode(node);
  return node.startsWith('"') ? (JSON.parse(node) as string) : node;
}

function printNode(node: JsonNode): string {
  // Only absurdly deep nesting is too long to indent; it is then shown on one line.
  return printJson(node, { indent: '2', sortKeys: false }) ?? (printJson(node, { indent: null, sortKeys: false }) as string);
}

function timeOf(node: JsonNode, type: ValueType): ClaimTime {
  if (type !== 'number' || typeof node !== 'string') {
    return { ok: false, reason: 'Not a time: it should be a number of seconds since 1970.' };
  }
  const seconds = Number(node);
  if (!Number.isFinite(seconds) || Math.abs(seconds * 1000) > MAX_DATE_MS) {
    return { ok: false, reason: 'Too far from 1970 to show as a date.' };
  }
  return { ok: true, seconds };
}

/**
 * A date and time, such as "2011-03-22 11:43:00 UTC-07:00", in the device's
 * time zone unless `offsetMinutes` (ahead of UTC) is given. A fraction of a
 * second is dropped.
 */
export function formatLocalTime(seconds: number, offsetMinutes?: number): string {
  const ms = seconds * 1000;
  const offset = offsetMinutes ?? -new Date(ms).getTimezoneOffset();
  // Shifted by the offset, the UTC fields of the date are the local ones.
  const date = new Date(ms + offset * 60_000);
  const pad = (value: number, length = 2) => String(value).padStart(length, '0');
  const year = date.getUTCFullYear();
  const day = `${year < 0 ? '-' : ''}${pad(Math.abs(year), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  const time = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
  const minutes = Math.round(Math.abs(offset));
  const zone = `UTC${offset < 0 ? '-' : '+'}${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  return `${day} ${time} ${zone}`;
}

/** A length of time in the largest whole unit that fits, such as "3 hours" or "1 day". */
export function formatDuration(seconds: number): string {
  const units: [number, string][] = [
    [365 * 86_400, 'year'],
    [30 * 86_400, 'month'],
    [86_400, 'day'],
    [3_600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ];
  const whole = Math.floor(Math.abs(seconds));
  for (const [size, unit] of units) {
    const count = Math.floor(whole / size);
    if (count >= 1) return `${count} ${unit}${count === 1 ? '' : 's'}`;
  }
  return 'less than a second';
}

export type Validity =
  | { state: 'expired'; exp: number }
  | { state: 'not-yet-valid'; nbf: number }
  | { state: 'valid'; exp: number | null };

/**
 * Whether the token's `exp` and `nbf` allow it to be used at `nowSeconds`.
 * A token expires at the moment of its `exp` (RFC 7519, section 4.1.4).
 * Claims that are not times are left out.
 */
export function validityAt(payload: DecodedPart, nowSeconds: number): Validity {
  const time = (name: string) => {
    const claim = payload.claims.find((each) => each.name === name && each.time?.ok);
    return claim?.time?.ok ? claim.time.seconds : null;
  };
  const exp = time('exp');
  const nbf = time('nbf');
  if (exp !== null && nowSeconds >= exp) return { state: 'expired', exp };
  if (nbf !== null && nowSeconds < nbf) return { state: 'not-yet-valid', nbf };
  return { state: 'valid', exp };
}
