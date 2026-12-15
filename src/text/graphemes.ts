/**
 * Splits text into grapheme clusters: what a reader sees as one character,
 * however many code points it is written with. An emoji with a skin tone, a
 * flag, a letter with combining accents and a CRLF line ending are one each.
 *
 * This follows the extended grapheme clusters of Unicode Standard Annex #29.
 * `Intl.Segmenter` does the same, but the app's JavaScript engine, Hermes,
 * does not have it.
 */
export function graphemes(text: string): string[] {
  return text.match(CLUSTER) ?? [];
}

/** Characters that attach to the one after them, such as the Arabic number sign. */
const PREPEND =
  '[\\u0600-\\u0605\\u06DD\\u070F\\u0890\\u0891\\u08E2\\u0D4E\\u{110BD}\\u{110CD}\\u{111C2}\\u{111C3}' +
  '\\u{113D1}\\u{1193F}\\u{11941}\\u{11A84}-\\u{11A89}\\u{11D46}\\u{11F02}]';

/** Spacing marks that stand on their own, mostly Myanmar vowels and tone marks. */
const SEPARATE_MARKS =
  '\\u102B\\u102C\\u1038\\u1062-\\u1064\\u1067-\\u106D\\u1083\\u1087-\\u108C\\u108F\\u109A-\\u109C' +
  '\\u1A61\\u1A63\\u1A64\\uAA7B\\uAA7D\\u{11720}\\u{11721}';

/** Marks that do not take up space of their own, and emoji skin tones. */
const EXTEND = '[\\p{Grapheme_Extend}\\p{Emoji_Modifier}]';

/** Anything that attaches to the character before it. U+200D is the zero-width joiner. */
const ATTACHED = `(?:${EXTEND}|[\\u200D\\u0E33\\u0EB3]|(?![${SEPARATE_MARKS}])\\p{Mc})`;

/** A Korean syllable, precomposed or written as separate jamo. */
const HANGUL =
  '[\\u1100-\\u115F\\uA960-\\uA97C]*' +
  '(?:[\\uAC00-\\uD7A3]|[\\u1160-\\u11A7\\uD7B0-\\uD7C6])[\\u1160-\\u11A7\\uD7B0-\\uD7C6]*[\\u11A8-\\u11FF\\uD7CB-\\uD7FB]*' +
  '|[\\u1100-\\u115F\\uA960-\\uA97C]+|[\\u11A8-\\u11FF\\uD7CB-\\uD7FB]+';

/** A flag, written as two regional indicators. */
const FLAG = '\\p{Regional_Indicator}{2}';

/** An emoji, or several joined into one, such as a family. */
const EMOJI = `\\p{Extended_Pictographic}(?:${EXTEND}*\\u200D\\p{Extended_Pictographic})*`;

/** Consonants that a virama joins into one conjunct, in the Indic scripts that do so. */
const CONSONANT =
  '[\\u0915-\\u0939\\u0958-\\u095F\\u0978-\\u097F' +
  '\\u0995-\\u09A8\\u09AA-\\u09B0\\u09B2\\u09B6-\\u09B9\\u09DC\\u09DD\\u09DF\\u09F0\\u09F1' +
  '\\u0A95-\\u0AA8\\u0AAA-\\u0AB0\\u0AB2\\u0AB3\\u0AB5-\\u0AB9\\u0AF9' +
  '\\u0B15-\\u0B28\\u0B2A-\\u0B30\\u0B32\\u0B33\\u0B35-\\u0B39\\u0B5C\\u0B5D\\u0B5F\\u0B71' +
  '\\u0C15-\\u0C28\\u0C2A-\\u0C39\\u0C58-\\u0C5A' +
  '\\u0D15-\\u0D3A]';
const VIRAMA = '[\\u094D\\u09CD\\u0ACD\\u0B4D\\u0C4D\\u0D4D]';
const JOINER = '[\\u200D\\p{Grapheme_Extend}]';
const CONJUNCT = `${CONSONANT}(?:(?=${JOINER}*?${VIRAMA})${JOINER}+${CONSONANT})*`;

/** Any other character that marks can attach to: not a control or format character. */
const BASE = '[^\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]';

const CLUSTER = new RegExp(
  `\\r\\n|${PREPEND}*(?:${HANGUL}|${FLAG}|${EMOJI}|${CONJUNCT}|${BASE})${ATTACHED}*|${PREPEND}+${ATTACHED}*|${ATTACHED}+|[^]`,
  'gu',
);
