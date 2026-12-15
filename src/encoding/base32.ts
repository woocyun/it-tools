const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Value of each Base32 character. Lowercase letters are read as uppercase. */
const VALUES: Record<string, number> = {};
for (let index = 0; index < 32; index++) {
  VALUES[ALPHABET[index]] = index;
  VALUES[ALPHABET[index].toLowerCase()] = index;
}

/**
 * How many `=` follow a final group of each length. A final group of 1, 3 or
 * 6 characters cannot come from whole bytes.
 */
const PADDING_FOR_LENGTH: Record<number, number> = { 0: 0, 2: 6, 4: 4, 5: 3, 7: 1 };

export type Base32Options = {
  /** End with `=` so the length is a multiple of 8. Default true. */
  padding?: boolean;
};

/** Encodes bytes as Base32 (RFC 4648 section 6), in uppercase, with no line breaks. */
export function bytesToBase32(bytes: Uint8Array, { padding = true }: Base32Options = {}): string {
  let output = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = ((buffer << 8) | byte) & 0xfff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += ALPHABET[(buffer >> bits) & 31];
    }
  }
  if (bits > 0) output += ALPHABET[(buffer << (5 - bits)) & 31];
  if (padding) output += '='.repeat(PADDING_FOR_LENGTH[output.length % 8]);
  return output;
}

export type Base32DecodeResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

/**
 * Decodes Base32 (RFC 4648 section 6). Lowercase letters, whitespace and line
 * breaks are accepted, and the `=` padding is optional, but when present it
 * must be correct. Bits left over after the last whole byte are ignored.
 */
export function base32ToBytes(input: string): Base32DecodeResult {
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
      return { ok: false, error: `Not Base32: ${what} at position ${index + 1}.` };
    }
    seen++;
  }
  const expectedPadding = PADDING_FOR_LENGTH[body.length % 8];
  if (expectedPadding === undefined) {
    return { ok: false, error: 'Not Base32: the length is one character too long or too short.' };
  }
  if (padding > 0 && padding !== expectedPadding) {
    return { ok: false, error: 'Not Base32: the "=" padding at the end is wrong.' };
  }

  const bytes = new Uint8Array(Math.floor((body.length * 5) / 8));
  let buffer = 0;
  let bits = 0;
  let byteIndex = 0;
  for (const character of body) {
    buffer = ((buffer << 5) | VALUES[character]) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes[byteIndex++] = (buffer >> bits) & 255;
    }
  }
  return { ok: true, bytes };
}
