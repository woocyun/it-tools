import { bytesToHex, utf8Encode } from '@/encoding/utf8';
import { GENERAL_CATEGORIES, generalCategory, scriptName, utf16Units, type GeneralCategory } from '@/text/code-points';
import { graphemes } from '@/text/graphemes';
import { formatCodePoint, unescapeText, type EscapeStyle, type UnescapeError } from '@/text/unicode-escapes';

/** The escape styles, labelled for the style menu, in the order shown. */
export const STYLE_OPTIONS: readonly { value: EscapeStyle; label: string }[] = [
  { value: 'code-points', label: 'U+XXXX list' },
  { value: 'js', label: 'JavaScript \\uXXXX' },
  { value: 'js-braces', label: 'JavaScript \\u{X}' },
  { value: 'css', label: 'CSS \\XXXX' },
  { value: 'html-hex', label: 'HTML &#xXXXX;' },
  { value: 'html-decimal', label: 'HTML &#NNNN;' },
  { value: 'python', label: 'Python \\u and \\U' },
  { value: 'percent', label: 'Percent-encoded UTF-8' },
];

export type CodePointInfo = {
  /** `U+XXXX`. */
  codePoint: string;
  decimal: number;
  /** UTF-16 code units in hex, such as `D83D DE00`. */
  utf16: string;
  /** UTF-8 bytes in hex, such as `F0 9F 98 80`. */
  utf8: string;
  category: GeneralCategory;
  categoryName: string;
  script?: string;
};

export type CharacterInfo = {
  /** The grapheme as it appears, or its code point if it would not show. */
  display: string;
  /** Whether `display` is the grapheme itself. */
  visible: boolean;
  codePoints: CodePointInfo[];
};

export function describeCodePoint(code: number): CodePointInfo {
  const category = generalCategory(code);
  return {
    codePoint: formatCodePoint(code),
    decimal: code,
    utf16: utf16Units(code),
    // A lone surrogate cannot be encoded: show the replacement character's bytes, as utf8Encode writes them.
    utf8: bytesToHex(utf8Encode(String.fromCodePoint(code)), ' ').toUpperCase(),
    category,
    categoryName: GENERAL_CATEGORIES[category],
    script: scriptName(code),
  };
}

/** Characters that do not show on their own: controls, formats, separators, unassigned and private use. */
const INVISIBLE = /^[\p{C}\p{Z}]+$/u;

/**
 * Describes the first `limit` characters of the text, each a grapheme cluster
 * (an emoji with a skin tone, or a letter with combining marks, is one),
 * with each of the code points it is written with.
 */
export function describeCharacters(text: string, limit: number): { characters: CharacterInfo[]; total: number } {
  const clusters = graphemes(text);
  const characters = clusters.slice(0, limit).map((cluster) => {
    const codes = Array.from(cluster, (char) => char.codePointAt(0)!);
    // A lone surrogate fails the u-flag test, so look at the code points.
    const visible = !codes.every((code) => (code >= 0xd800 && code <= 0xdfff) || INVISIBLE.test(String.fromCodePoint(code)));
    return {
      display: visible ? cluster : codes.map(formatCodePoint).join(' '),
      visible,
      codePoints: codes.map(describeCodePoint),
    };
  });
  return { characters, total: clusters.length };
}

/** Where an index (in UTF-16 code units) falls, counted in characters from 1. */
function where(input: string, index: number): string {
  const before = Array.from(input.slice(0, index));
  const lines = before.filter((char) => char === '\n').length;
  if (lines === 0) return `character ${before.length + 1}`;
  const column = before.length - before.lastIndexOf('\n');
  return `line ${lines + 1}, column ${column}`;
}

function quote(sequence: string): string {
  return `\u201C${sequence}\u201D`;
}

const UTF8_PROBLEMS: Readonly<Record<string, string>> = {
  'invalid-byte': 'has a byte that never appears in UTF-8',
  'unexpected-continuation': 'starts with a continuation byte (80 to BF)',
  'missing-continuation': 'starts a multi-byte character that its next byte does not continue',
  truncated: 'starts a multi-byte character, but the bytes end first',
  overlong: 'uses more bytes than the character needs (an overlong encoding)',
  surrogate: 'encodes a surrogate, which UTF-8 does not allow',
  'too-large': 'encodes a value past U+10FFFF',
};

/** A short message for an escape that cannot be read, saying where it is. */
export function describeUnescapeError(input: string, error: UnescapeError): string {
  const at = `${quote(error.sequence)} at ${where(input, error.index)}`;
  switch (error.reason) {
    case 'digits':
      return `${at} needs ${error.expected}.`;
    case 'unterminated':
      return `${at} needs ${error.expected}.`;
    case 'unknown-escape':
      return error.sequence === '\\'
        ? `The backslash at ${where(input, error.index)} has nothing after it.`
        : `${at} is not an escape this tool reads.`;
    case 'lone-surrogate': {
      const value = formatCodePoint(error.value!);
      return error.value! <= 0xdbff
        ? `${at} is a lone surrogate (${value}): a high surrogate needs a low one (DC00 to DFFF) right after it.`
        : `${at} is a lone surrogate (${value}): a low surrogate must follow a high one (D800 to DBFF).`;
    }
    case 'too-large':
      return `${at} is past U+10FFFF, the last code point.`;
    case 'utf8':
      return `${at} is not valid UTF-8: it ${UTF8_PROBLEMS[error.utf8!]}.`;
  }
}

export type Decoded = { ok: true; text: string; escapes: number } | { ok: false; error: string };

/** Reads escapes and code points back into text, or says what is wrong and where. */
export function unicodeToText(input: string): Decoded {
  const result = unescapeText(input);
  if (!result.ok) return { ok: false, error: describeUnescapeError(input, result.error) };
  return result;
}
