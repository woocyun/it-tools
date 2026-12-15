// The percent-encode sets of the WHATWG URL Standard. Each part of a URL
// escapes a different set of characters; everything outside printable ASCII
// is escaped everywhere.

import { utf8Encode } from '@/encoding/utf8';

/** Printable ASCII characters that a set escapes. */
type EncodeSet = string;

export const C0_CONTROL_SET: EncodeSet = '';
export const FRAGMENT_SET: EncodeSet = ' "<>`';
export const QUERY_SET: EncodeSet = ' "#<>';
export const SPECIAL_QUERY_SET: EncodeSet = `${QUERY_SET}'`;
export const PATH_SET: EncodeSet = `${QUERY_SET}?^\`{}`;
export const USERINFO_SET: EncodeSet = `${PATH_SET}/:;=@[\\]|`;

function escapeByte(byte: number): string {
  return `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
}

/** Escapes the characters of `text` that are in `set`, and all that are not printable ASCII, as UTF-8. */
export function percentEncodeSet(text: string, set: EncodeSet): string {
  let output = '';
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code >= 0x20 && code < 0x7f && !set.includes(char)) {
      output += char;
    } else {
      for (const byte of utf8Encode(char)) output += escapeByte(byte);
    }
  }
  return output;
}
