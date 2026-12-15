import { utf8DecodeStrict, utf8Encode, type Utf8ErrorReason } from '@/encoding/utf8';

/**
 * Ways of writing a character as an escape sequence, shown here for U+00E9
 * and U+1F600:
 *
 * - `code-points`: `U+00E9 U+1F600`, a list separated by spaces.
 * - `js`: `\u00E9 \uD83D\uDE00`, UTF-16 code units, so astral characters
 *   take a surrogate pair. Also Java, C# and JSON.
 * - `js-braces`: `\u{E9} \u{1F600}`, the code point (ES2015 and later).
 * - `css`: `\00E9 \1F600 `, ended by a space.
 * - `html-hex`: `&#xE9; &#x1F600;`.
 * - `html-decimal`: `&#233; &#128512;`.
 * - `python`: `\u00E9 \U0001F600`, also C and C++.
 * - `percent`: `%C3%A9 %F0%9F%98%80`, the UTF-8 bytes, as in URLs.
 */
export type EscapeStyle = 'code-points' | 'js' | 'js-braces' | 'css' | 'html-hex' | 'html-decimal' | 'python' | 'percent';

export const ESCAPE_STYLES: readonly EscapeStyle[] = [
  'code-points',
  'js',
  'js-braces',
  'css',
  'html-hex',
  'html-decimal',
  'python',
  'percent',
];

function hex(value: number, width = 0): string {
  return value.toString(16).toUpperCase().padStart(width, '0');
}

/** A code point as `U+XXXX`, with at least four hex digits. */
export function formatCodePoint(code: number): string {
  return `U+${hex(code, 4)}`;
}

/** Escapes one character (a code point, or a lone surrogate) in a style. */
export function escapeCharacter(char: string, style: EscapeStyle): string {
  const code = char.codePointAt(0)!;
  switch (style) {
    case 'code-points':
      return formatCodePoint(code);
    case 'js': {
      let units = '';
      for (let index = 0; index < char.length; index++) units += `\\u${hex(char.charCodeAt(index), 4)}`;
      return units;
    }
    case 'js-braces':
      return `\\u{${hex(code)}}`;
    case 'css':
      return `\\${hex(code, 4)} `;
    case 'html-hex':
      return `&#x${hex(code)};`;
    case 'html-decimal':
      return `&#${code};`;
    case 'python':
      return code > 0xffff ? `\\U${hex(code, 8)}` : `\\u${hex(code, 4)}`;
    case 'percent':
      return Array.from(utf8Encode(char), (byte) => `%${hex(byte, 2)}`).join('');
  }
}

const SEPARATOR = /^[\s,]$/;

/**
 * Writes text as escape sequences.
 *
 * With `onlyNonAscii`, characters from ASCII are kept as they are, except
 * those that would otherwise be read back as the start of an escape (`\`,
 * `%`, the `&` of `&#` and the `+` of `U+`), so that `unescapeText` gives the
 * text back. If nothing but spaces, line breaks and commas would be left
 * unescaped, those are escaped too, since between escapes they are read as
 * separators. The `code-points` style always lists every character.
 */
export function escapeText(text: string, style: EscapeStyle, onlyNonAscii = false): string {
  const chars = Array.from(text);
  if (style === 'code-points') return chars.map((char) => formatCodePoint(char.codePointAt(0)!)).join(' ');
  const escape = chars.map((char, index) => {
    if (!onlyNonAscii) return true;
    if (char.codePointAt(0)! >= 0x80 || char === '\\' || char === '%') return true;
    if (char === '&' && chars[index + 1] === '#') return true;
    if (char === '+' && (chars[index - 1] === 'U' || chars[index - 1] === 'u')) return true;
    return false;
  });
  if (escape.some(Boolean) && chars.every((char, index) => escape[index] || SEPARATOR.test(char))) {
    escape.fill(true);
  }
  let output = '';
  chars.forEach((char, index) => {
    output += escape[index] ? escapeCharacter(char, style) : char;
  });
  // A CSS escape is ended by a space, which is not needed at the very end.
  return style === 'css' && output.endsWith(' ') && escape[chars.length - 1] ? output.slice(0, -1) : output;
}

/** Why escape sequences could not be read. */
export type UnescapeReason =
  /** An escape without the digits it needs, such as `\u12` or `&#;`. */
  | 'digits'
  /** `\u{` with no `}`, or `&#...` with no `;`. */
  | 'unterminated'
  /** A backslash followed by a letter that starts no escape, or by nothing. */
  | 'unknown-escape'
  /** A high surrogate (U+D800 to U+DBFF) not followed by a low one, or a low one on its own. */
  | 'lone-surrogate'
  /** A value past U+10FFFF. */
  | 'too-large'
  /** Percent-encoded bytes that are not valid UTF-8. */
  | 'utf8';

export type UnescapeError = {
  reason: UnescapeReason;
  /** The escape sequence as written, or the start of it. */
  sequence: string;
  /** Where the sequence starts in the input, in UTF-16 code units, from 0. */
  index: number;
  /** For `digits` and `unterminated`: what is missing, such as "4 hex digits" or "a closing }". */
  expected?: string;
  /** For `lone-surrogate` and `too-large`: the value. */
  value?: number;
  /** For `utf8`: why the bytes are not valid UTF-8. */
  utf8?: Utf8ErrorReason;
};

export type UnescapeResult =
  | {
      ok: true;
      text: string;
      /** How many escape sequences were read. */
      escapes: number;
    }
  | { ok: false; error: UnescapeError };

type Token =
  | { kind: 'code'; value: number; index: number; raw: string }
  | { kind: 'byte'; value: number; index: number; raw: string }
  | { kind: 'literal'; text: string; index: number };

const SIMPLE_ESCAPES: Readonly<Record<string, number>> = {
  n: 0x0a,
  r: 0x0d,
  t: 0x09,
  '\\': 0x5c,
  '"': 0x22,
  "'": 0x27,
  '/': 0x2f,
};

const HEX = /[0-9A-Fa-f]/;

function readHex(input: string, from: number, max: number): string {
  let end = from;
  while (end < input.length && end - from < max && HEX.test(input[end])) end++;
  return input.slice(from, end);
}

function readDecimal(input: string, from: number): string {
  let end = from;
  while (end < input.length && input[end] >= '0' && input[end] <= '9') end++;
  return input.slice(from, end);
}

/** A hex value that may be too long to hold, capped just past U+10FFFF. */
function hexValue(digits: string): number {
  const trimmed = digits.replace(/^0+/, '');
  return trimmed.length > 8 ? 0x110000 : parseInt(trimmed || '0', 16);
}

class Fail {
  constructor(readonly error: UnescapeError) {}
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  const fail = (reason: UnescapeReason, end: number, extra: Partial<UnescapeError> = {}) => {
    throw new Fail({ reason, sequence: input.slice(index, end), index, ...extra });
  };
  const code = (value: number, end: number) => {
    tokens.push({ kind: 'code', value, index, raw: input.slice(index, end) });
    index = end;
  };
  while (index < input.length) {
    const char = input[index];
    const next = input[index + 1];
    if (char === '\\') {
      if (next === 'u' && input[index + 2] === '{') {
        const digits = readHex(input, index + 3, Infinity);
        const close = index + 3 + digits.length;
        if (digits === '') fail('digits', close, { expected: 'hex digits' });
        if (input[close] !== '}') fail('unterminated', close, { expected: 'a closing }' });
        code(hexValue(digits), close + 1);
      } else if (next === 'u' || next === 'U' || next === 'x') {
        const width = next === 'u' ? 4 : next === 'U' ? 8 : 2;
        const digits = readHex(input, index + 2, width);
        if (digits.length < width) fail('digits', index + 2 + digits.length, { expected: `${width} hex digits` });
        code(hexValue(digits), index + 2 + width);
      } else if (next !== undefined && HEX.test(next)) {
        // CSS: one to six hex digits, and one optional space (or line break) to end it.
        const digits = readHex(input, index + 1, 6);
        let end = index + 1 + digits.length;
        if (input.startsWith('\r\n', end)) end += 2;
        else if (end < input.length && /[ \t\n\r\f]/.test(input[end])) end += 1;
        code(hexValue(digits), end);
      } else if (next !== undefined && next in SIMPLE_ESCAPES) {
        code(SIMPLE_ESCAPES[next], index + 2);
      } else {
        fail('unknown-escape', next === undefined ? index + 1 : index + 1 + String.fromCodePoint(input.codePointAt(index + 1)!).length);
      }
    } else if (char === '&' && next === '#') {
      const isHex = input[index + 2] === 'x' || input[index + 2] === 'X';
      const start = index + (isHex ? 3 : 2);
      const digits = isHex ? readHex(input, start, Infinity) : readDecimal(input, start);
      const end = start + digits.length;
      if (digits === '') fail('digits', end, { expected: isHex ? 'hex digits' : 'digits' });
      if (input[end] !== ';') fail('unterminated', end, { expected: 'a closing ;' });
      const trimmed = digits.replace(/^0+/, '');
      const value = isHex ? hexValue(digits) : trimmed.length > 8 ? 0x110000 : parseInt(trimmed || '0', 10);
      code(value, end + 1);
    } else if (char === '%') {
      const digits = readHex(input, index + 1, 2);
      if (digits.length < 2) fail('digits', index + 1 + digits.length, { expected: '2 hex digits' });
      tokens.push({ kind: 'byte', value: parseInt(digits, 16), index, raw: input.slice(index, index + 3) });
      index += 3;
    } else if ((char === 'U' || char === 'u') && next === '+') {
      const digits = readHex(input, index + 2, 6);
      if (digits === '') fail('digits', index + 2, { expected: '4 to 6 hex digits' });
      code(hexValue(digits), index + 2 + digits.length);
    } else {
      const literal = String.fromCodePoint(input.codePointAt(index)!);
      tokens.push({ kind: 'literal', text: literal, index });
      index += literal.length;
    }
  }
  return tokens;
}

/**
 * Reads escape sequences back into text. Any of the `EscapeStyle` forms are
 * read, mixed in any order, as well as `\xXX` and the simple escapes `\n`,
 * `\r`, `\t`, `\\`, `\"`, `\'` and `\/`.
 *
 * When the input is nothing but escapes, the spaces, line breaks and commas
 * between them are separators and are dropped, so `U+0048 U+0069` is "Hi".
 * Otherwise other characters are kept as they are, so `caf\u00E9 au lait`
 * keeps its spaces.
 *
 * A surrogate pair, such as `\uD83D\uDE00`, becomes one character; a lone
 * surrogate is an error, and so is a value past U+10FFFF. Consecutive
 * percent-encoded bytes are read together as UTF-8.
 */
export function unescapeText(input: string): UnescapeResult {
  let tokens: Token[];
  try {
    tokens = tokenize(input);
  } catch (caught) {
    if (caught instanceof Fail) return { ok: false, error: caught.error };
    throw caught;
  }
  const escapes = tokens.filter((token) => token.kind !== 'literal').length;
  const onlyEscapes =
    escapes > 0 && tokens.every((token) => token.kind !== 'literal' || SEPARATOR.test(token.text));
  if (onlyEscapes) tokens = tokens.filter((token) => token.kind !== 'literal');

  let output = '';
  let position = 0;
  while (position < tokens.length) {
    const token = tokens[position];
    if (token.kind === 'literal') {
      output += token.text;
      position += 1;
    } else if (token.kind === 'byte') {
      const run: Extract<Token, { kind: 'byte' }>[] = [];
      while (position < tokens.length && tokens[position].kind === 'byte') {
        run.push(tokens[position] as Extract<Token, { kind: 'byte' }>);
        position += 1;
      }
      const decoded = utf8DecodeStrict(Uint8Array.from(run, (byte) => byte.value));
      if (!decoded.ok) {
        const first = run[decoded.error.start];
        const last = run[Math.min(decoded.error.at, run.length - 1)];
        const sequence = input.slice(first.index, last.index + last.raw.length);
        return {
          ok: false,
          error: { reason: 'utf8', sequence, index: first.index, utf8: decoded.error.reason },
        };
      }
      output += decoded.text;
    } else {
      const value = token.value;
      if (value > 0x10ffff) {
        return { ok: false, error: { reason: 'too-large', sequence: token.raw, index: token.index, value } };
      }
      if (value >= 0xd800 && value <= 0xdbff) {
        const low = tokens[position + 1];
        if (low && low.kind === 'code' && low.value >= 0xdc00 && low.value <= 0xdfff) {
          output += String.fromCharCode(value, low.value);
          position += 2;
          continue;
        }
      }
      if (value >= 0xd800 && value <= 0xdfff) {
        return { ok: false, error: { reason: 'lone-surrogate', sequence: token.raw, index: token.index, value } };
      }
      output += String.fromCodePoint(value);
      position += 1;
    }
  }
  return { ok: true, text: output, escapes };
}
