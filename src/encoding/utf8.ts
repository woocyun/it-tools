/**
 * Encodes text as UTF-8. A lone surrogate, which cannot be encoded, becomes
 * U+FFFD, as `TextEncoder` does.
 */
export function utf8Encode(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const character of text) {
    let code = character.codePointAt(0)!;
    if (code >= 0xd800 && code <= 0xdfff) code = 0xfffd;
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 63),
        0x80 | ((code >> 6) & 63),
        0x80 | (code & 63),
      );
    }
  }
  return Uint8Array.from(bytes);
}

/** Why a byte sequence is not valid UTF-8. */
export type Utf8ErrorReason =
  /** A byte that never appears in UTF-8: 0xc0, 0xc1 or 0xf5 to 0xff. */
  | 'invalid-byte'
  /** A continuation byte (10xxxxxx) with no lead byte before it. */
  | 'unexpected-continuation'
  /** A lead byte not followed by enough continuation bytes. */
  | 'missing-continuation'
  /** The bytes end in the middle of a character. */
  | 'truncated'
  /** A character encoded with more bytes than it needs. */
  | 'overlong'
  /** An encoded surrogate, U+D800 to U+DFFF. */
  | 'surrogate'
  /** A value past U+10FFFF. */
  | 'too-large';

export type Utf8Error = {
  reason: Utf8ErrorReason;
  /** Index of the first byte of the character that fails. */
  start: number;
  /**
   * Index of the byte where decoding fails: the same as `start`, except for a
   * missing continuation byte, where it is the byte found in its place.
   */
  at: number;
};

/**
 * Decodes UTF-8, or says where and why the bytes are not valid UTF-8: a
 * truncated or overlong sequence, an encoded surrogate, or a value past
 * U+10FFFF.
 */
export function utf8DecodeStrict(bytes: Uint8Array): { ok: true; text: string } | { ok: false; error: Utf8Error } {
  let output = '';
  let index = 0;
  const fail = (reason: Utf8ErrorReason, at = index) => ({ ok: false as const, error: { reason, start: index, at } });
  while (index < bytes.length) {
    const first = bytes[index];
    let length: number;
    let code: number;
    let min: number;
    if (first < 0x80) {
      output += String.fromCharCode(first);
      index += 1;
      continue;
    } else if (first >= 0x80 && first <= 0xbf) {
      return fail('unexpected-continuation');
    } else if (first >= 0xc2 && first <= 0xdf) {
      length = 2;
      code = first & 0x1f;
      min = 0x80;
    } else if (first >= 0xe0 && first <= 0xef) {
      length = 3;
      code = first & 0x0f;
      min = 0x800;
    } else if (first >= 0xf0 && first <= 0xf4) {
      length = 4;
      code = first & 0x07;
      min = 0x10000;
    } else {
      return fail('invalid-byte');
    }
    for (let offset = 1; offset < length; offset++) {
      if (index + offset >= bytes.length) return fail('truncated');
      const next = bytes[index + offset];
      if ((next & 0xc0) !== 0x80) return fail('missing-continuation', index + offset);
      code = (code << 6) | (next & 63);
    }
    if (code < min) return fail('overlong');
    if (code > 0x10ffff) return fail('too-large');
    if (code >= 0xd800 && code <= 0xdfff) return fail('surrogate');
    output += String.fromCodePoint(code);
    index += length;
  }
  return { ok: true, text: output };
}

/**
 * Decodes UTF-8, or returns `null` if the bytes are not valid UTF-8 (see
 * `utf8DecodeStrict` for where and why).
 */
export function utf8Decode(bytes: Uint8Array): string | null {
  const result = utf8DecodeStrict(bytes);
  return result.ok ? result.text : null;
}

/**
 * Decodes UTF-8 the way `TextDecoder` does: each invalid sequence, or the
 * longest valid start of one, becomes U+FFFD, and decoding carries on.
 */
export function utf8DecodeLenient(bytes: Uint8Array): string {
  let output = '';
  let needed = 0;
  let seen = 0;
  let code = 0;
  let lower = 0x80;
  let upper = 0xbf;
  for (let index = 0; index < bytes.length; index++) {
    const byte = bytes[index];
    if (needed === 0) {
      if (byte < 0x80) {
        output += String.fromCharCode(byte);
      } else if (byte >= 0xc2 && byte <= 0xdf) {
        needed = 1;
        code = byte & 0x1f;
      } else if (byte >= 0xe0 && byte <= 0xef) {
        if (byte === 0xe0) lower = 0xa0;
        if (byte === 0xed) upper = 0x9f;
        needed = 2;
        code = byte & 0x0f;
      } else if (byte >= 0xf0 && byte <= 0xf4) {
        if (byte === 0xf0) lower = 0x90;
        if (byte === 0xf4) upper = 0x8f;
        needed = 3;
        code = byte & 0x07;
      } else {
        output += '\ufffd';
      }
      continue;
    }
    if (byte < lower || byte > upper) {
      // The sequence so far is replaced, and this byte starts afresh.
      needed = seen = code = 0;
      lower = 0x80;
      upper = 0xbf;
      output += '\ufffd';
      index -= 1;
      continue;
    }
    lower = 0x80;
    upper = 0xbf;
    code = (code << 6) | (byte & 0x3f);
    seen += 1;
    if (seen === needed) {
      output += String.fromCodePoint(code);
      needed = seen = code = 0;
    }
  }
  if (needed !== 0) output += '\ufffd';
  return output;
}

/** Bytes as space-separated lowercase hex pairs, such as "c3 a9". */
export function bytesToHex(bytes: Uint8Array, separator = ' '): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(separator);
}
