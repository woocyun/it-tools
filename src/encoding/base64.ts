const STANDARD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const URL_SAFE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Value of each Base64 character, accepting both the standard and URL-safe alphabets. */
const VALUES: Record<string, number> = {};
for (let index = 0; index < 64; index++) {
  VALUES[STANDARD[index]] = index;
  VALUES[URL_SAFE[index]] = index;
}

export type Base64Options = {
  /** Use `-` and `_` in place of `+` and `/` (RFC 4648 section 5). Default false. */
  urlSafe?: boolean;
  /** End with `=` so the length is a multiple of 4. Default true. */
  padding?: boolean;
};

/** Encodes bytes as Base64 (RFC 4648), with no line breaks. */
export function bytesToBase64(bytes: Uint8Array, { urlSafe = false, padding = true }: Base64Options = {}): string {
  const alphabet = urlSafe ? URL_SAFE : STANDARD;
  const pad = padding ? '=' : '';
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const remaining = bytes.length - index;
    const chunk = (bytes[index] << 16) | ((bytes[index + 1] ?? 0) << 8) | (bytes[index + 2] ?? 0);
    output += alphabet[(chunk >> 18) & 63];
    output += alphabet[(chunk >> 12) & 63];
    output += remaining > 1 ? alphabet[(chunk >> 6) & 63] : pad;
    output += remaining > 2 ? alphabet[chunk & 63] : pad;
  }
  return output;
}

export type Base64DecodeResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

/**
 * Decodes Base64 in either alphabet. Whitespace and line breaks are ignored,
 * and the `=` padding is optional, but when present it must be correct.
 */
export function base64ToBytes(input: string): Base64DecodeResult {
  const compact = input.replace(/\s+/g, '');
  const body = compact.replace(/=+$/, '');
  const padding = compact.length - body.length;

  // Positions in errors count every character as typed, whitespace included.
  let seen = 0;
  for (let index = 0; index < input.length && seen < body.length; index++) {
    const character = input[index];
    if (/\s/.test(character)) continue;
    if (VALUES[character] === undefined) {
      const what = character === '=' ? '"=" before the end' : `"${character}"`;
      return { ok: false, error: `Not Base64: ${what} at position ${index + 1}.` };
    }
    seen++;
  }
  if (body.length % 4 === 1) {
    return { ok: false, error: 'Not Base64: the length is one character too long or too short.' };
  }
  if (padding > 0 && (padding > 2 || compact.length % 4 !== 0)) {
    return { ok: false, error: 'Not Base64: the "=" padding at the end is wrong.' };
  }

  const bytes = new Uint8Array(Math.floor((body.length * 3) / 4));
  let byteIndex = 0;
  for (let index = 0; index < body.length; index += 4) {
    const a = VALUES[body[index]];
    const b = VALUES[body[index + 1]];
    const c = VALUES[body[index + 2]] ?? 0;
    const d = VALUES[body[index + 3]] ?? 0;
    const chunk = (a << 18) | (b << 12) | (c << 6) | d;
    bytes[byteIndex++] = (chunk >> 16) & 255;
    if (index + 2 < body.length) bytes[byteIndex++] = (chunk >> 8) & 255;
    if (index + 3 < body.length) bytes[byteIndex++] = chunk & 255;
  }
  return { ok: true, bytes };
}
