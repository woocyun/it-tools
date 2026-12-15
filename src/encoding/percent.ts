import { utf8Decode, utf8DecodeLenient, utf8Encode } from './utf8';

/**
 * How much of the text is escaped.
 *
 * `component` is for one piece of a URL, such as a path segment or a query
 * value: everything is escaped except the unreserved characters of RFC 3986,
 * which are letters, digits and `- . _ ~`.
 *
 * `url` is for a whole URL: the reserved characters that give a URL its
 * structure are kept too, and so are escapes already in it.
 */
export type EncodeScope = 'component' | 'url';

const UNRESERVED = /^[A-Za-z0-9\-._~]$/;
/** The gen-delims and sub-delims of RFC 3986. */
const RESERVED = ":/?#[]@!$&'()*+,;=";
const HEX_PAIR = /^[0-9A-Fa-f]{2}$/;

function escape(char: string): string {
  return Array.from(utf8Encode(char), (byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');
}

/**
 * Percent-encodes text: each character that is not kept is replaced by its
 * UTF-8 bytes, written as `%` and two uppercase hex digits.
 *
 * In the `component` scope this escapes more than `encodeURIComponent`, which
 * leaves `! ' ( ) *` alone. With `spaceAsPlus` a space becomes `+`, as HTML
 * forms write query strings; the option applies to the `component` scope only,
 * since a `+` in a URL's path is a plus sign.
 *
 * In the `url` scope a `%` that already starts an escape is kept, so encoding
 * a URL twice does not change it. Any other `%` becomes `%25`.
 */
export function percentEncode(text: string, scope: EncodeScope, spaceAsPlus = false): string {
  let output = '';
  let index = 0;
  while (index < text.length) {
    // Stepping by code point keeps a surrogate pair together, so it is
    // escaped as one four-byte character.
    const char = String.fromCodePoint(text.codePointAt(index)!);
    const next = index + char.length;
    if (UNRESERVED.test(char)) {
      output += char;
    } else if (scope === 'url' && RESERVED.includes(char)) {
      output += char;
    } else if (scope === 'url' && char === '%' && HEX_PAIR.test(text.slice(next, next + 2))) {
      output += char;
    } else if (scope === 'component' && spaceAsPlus && char === ' ') {
      output += '+';
    } else {
      output += escape(char);
    }
    index = next;
  }
  return output;
}

export type DecodeResult = { ok: true; value: string } | { ok: false; error: string };

/**
 * Decodes percent escapes and reads their bytes as UTF-8. Text that is not
 * escaped is passed through. With `plusAsSpace` a `+` becomes a space, as in
 * a query string written by an HTML form; `%2B` is still a plus sign.
 *
 * Positions in errors count characters from 1.
 */
export function percentDecode(input: string, plusAsSpace = false): DecodeResult {
  let output = '';
  let index = 0;
  while (index < input.length) {
    const char = input[index];
    if (char !== '%') {
      output += plusAsSpace && char === '+' ? ' ' : char;
      index += 1;
      continue;
    }

    // A run of escapes is decoded together, since one character can take up
    // to four of them.
    const start = index;
    const bytes: number[] = [];
    while (input[index] === '%') {
      const pair = input.slice(index + 1, index + 3);
      if (!HEX_PAIR.test(pair)) {
        // By code point, so half of a surrogate pair is never quoted.
        const shown = `%${Array.from(input.slice(index + 1)).slice(0, 2).join('')}`;
        return {
          ok: false,
          error: `"${shown}" at position ${index + 1} is not an escape. A % is followed by two hex digits, and a % on its own is written %25.`,
        };
      }
      bytes.push(parseInt(pair, 16));
      index += 3;
    }

    let offset = 0;
    while (offset < bytes.length) {
      let decoded: string | null = null;
      let length = 0;
      while (decoded === null && length < 4 && offset + length < bytes.length) {
        length += 1;
        decoded = utf8Decode(Uint8Array.from(bytes.slice(offset, offset + length)));
      }
      if (decoded === null) {
        const position = start + offset * 3;
        return {
          ok: false,
          error: `${input.slice(position, position + 3)} at position ${position + 1} is not UTF-8. The escapes may be in another encoding, such as Latin-1.`,
        };
      }
      output += decoded;
      offset += length;
    }
  }
  return { ok: true, value: output };
}

/**
 * Decodes percent escapes as browsers do when they read a URL, and never
 * fails: a `%` that does not start an escape is kept as it is, and bytes that
 * are not UTF-8 become U+FFFD. With `plusAsSpace` a `+` becomes a space, as
 * in a query string written by an HTML form.
 */
export function percentDecodeLenient(input: string, plusAsSpace = false): string {
  const text = plusAsSpace ? input.replace(/\+/g, ' ') : input;
  if (!text.includes('%')) return text;
  const bytes: number[] = [];
  for (const byte of utf8Encode(text)) bytes.push(byte);
  const decoded: number[] = [];
  for (let index = 0; index < bytes.length; index++) {
    const pair = String.fromCharCode(bytes[index + 1] ?? 0, bytes[index + 2] ?? 0);
    if (bytes[index] === 0x25 && HEX_PAIR.test(pair)) {
      decoded.push(parseInt(pair, 16));
      index += 2;
    } else {
      decoded.push(bytes[index]);
    }
  }
  return utf8DecodeLenient(Uint8Array.from(decoded));
}
