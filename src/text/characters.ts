import { graphemes } from './graphemes';

/**
 * What a visible character is, for tools that spell text out one character at a time.
 *
 * - `letter`: one of A to Z, possibly with accents. `base` is the plain lowercase letter, `upper` says whether it was
 *   written as a capital, and `accented` whether it carried marks, such as `é` or `Å`, that were taken off to find it.
 * - `digit`: one of 0 to 9.
 * - `symbol`: a space, line break or common punctuation mark with a readable name, such as `question mark`.
 * - `other`: anything else, such as an emoji, a letter from another script or `ß`.
 */
export type CharacterInfo =
  | { kind: 'letter'; char: string; base: string; upper: boolean; accented: boolean }
  | { kind: 'digit'; char: string; digit: number }
  | { kind: 'symbol'; char: string; name: string }
  | { kind: 'other'; char: string };

/**
 * Readable names of spaces, line breaks and common punctuation, lowercase. Curly quotes and dashes share the names of
 * their plain forms.
 */
export const SYMBOL_NAMES: Readonly<Record<string, string>> = {
  ' ': 'space',
  '\u00A0': 'space',
  '\t': 'tab',
  '\n': 'new line',
  '\r\n': 'new line',
  '\r': 'new line',
  '.': 'period',
  ',': 'comma',
  '-': 'dash',
  '\u2010': 'dash',
  '\u2011': 'dash',
  '\u2012': 'dash',
  '\u2013': 'dash',
  '\u2014': 'dash',
  '\u2212': 'minus',
  _: 'underscore',
  '!': 'exclamation mark',
  '?': 'question mark',
  ':': 'colon',
  ';': 'semicolon',
  "'": 'apostrophe',
  '\u2018': 'apostrophe',
  '\u2019': 'apostrophe',
  '"': 'quote',
  '\u201C': 'quote',
  '\u201D': 'quote',
  '`': 'backtick',
  '(': 'open parenthesis',
  ')': 'close parenthesis',
  '[': 'open bracket',
  ']': 'close bracket',
  '{': 'open brace',
  '}': 'close brace',
  '<': 'less than',
  '>': 'greater than',
  '/': 'slash',
  '\\': 'backslash',
  '|': 'vertical bar',
  '@': 'at sign',
  '#': 'hash',
  $: 'dollar',
  '%': 'percent',
  '^': 'caret',
  '&': 'ampersand',
  '*': 'asterisk',
  '+': 'plus',
  '=': 'equals',
  '~': 'tilde',
  '\u2026': 'ellipsis',
  '\u20AC': 'euro',
  '\u00A3': 'pound',
};

/** The character for each symbol name, the plain ASCII one where several share it. */
const SYMBOLS_BY_NAME: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [char, name] of Object.entries(SYMBOL_NAMES)) {
    if (!map.has(name)) map.set(name, char);
  }
  return map;
})();

/** The character a symbol name stands for, case and extra spaces ignored, or undefined if it is not one. */
export function symbolForName(name: string): string | undefined {
  return SYMBOLS_BY_NAME.get(name.trim().replace(/\s+/g, ' ').toLowerCase());
}

const MARKS = /\p{M}/gu;

/** Describes one visible character, as given by `graphemes`. */
export function describeCharacter(char: string): CharacterInfo {
  const name = SYMBOL_NAMES[char];
  if (name !== undefined) return { kind: 'symbol', char, name };
  if (/^[0-9]$/.test(char)) return { kind: 'digit', char, digit: Number(char) };
  // Taking off the marks after canonical decomposition finds the base letter of `é`, `Å` and `ñ`, also when the
  // accent was typed as a separate combining mark. Letters such as `ß`, `æ` and `ø` do not decompose.
  const base = char.normalize('NFD').replace(MARKS, '');
  if (/^[A-Za-z]$/.test(base)) {
    return {
      kind: 'letter',
      char,
      base: base.toLowerCase(),
      upper: base !== base.toLowerCase(),
      accented: base !== char,
    };
  }
  return { kind: 'other', char };
}

/** Splits text into visible characters and describes each. */
export function describeText(text: string): CharacterInfo[] {
  return graphemes(text).map(describeCharacter);
}
