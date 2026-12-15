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

/**
 * Decodes UTF-8, or returns `null` if the bytes are not valid UTF-8: a
 * truncated or overlong sequence, an encoded surrogate, or a value past
 * U+10FFFF.
 */
export function utf8Decode(bytes: Uint8Array): string | null {
  let output = '';
  let index = 0;
  while (index < bytes.length) {
    const first = bytes[index];
    let length: number;
    let code: number;
    let min: number;
    if (first < 0x80) {
      output += String.fromCharCode(first);
      index += 1;
      continue;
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
      return null;
    }
    if (index + length > bytes.length) return null;
    for (let offset = 1; offset < length; offset++) {
      const next = bytes[index + offset];
      if ((next & 0xc0) !== 0x80) return null;
      code = (code << 6) | (next & 63);
    }
    if (code < min || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return null;
    output += String.fromCodePoint(code);
    index += length;
  }
  return output;
}

/** Bytes as space-separated lowercase hex pairs, such as "c3 a9". */
export function bytesToHex(bytes: Uint8Array, separator = ' '): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(separator);
}
