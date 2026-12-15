import { splitWords } from '@/text/words';

export type Separator = '-' | '_' | '.';

export type SlugOptions = {
  separator: Separator;
  lowercase: boolean;
  /** Keep only the letters A to Z and digits 0 to 9. Letters from other scripts are dropped. */
  asciiOnly: boolean;
  /** The most characters in the slug, or null for no limit. */
  maxLength: number | null;
};

export type Slug = {
  slug: string;
  /** Whether letters or digits were dropped because they are not ASCII. */
  dropped: boolean;
  /** Whether the slug was shortened to `maxLength`, and whether a word had to be cut to get there. */
  shortened: boolean;
  cutWord: boolean;
};

export const defaultOptions: SlugOptions = { separator: '-', lowercase: true, asciiOnly: true, maxLength: null };

/**
 * Letters that Unicode does not decompose into a base letter and an accent, so removing combining marks leaves them
 * as they are. The table covers the ones common in European languages and spells them the way those languages do
 * in plain ASCII (German `ß` as `ss`, Danish `æ` as `ae`). It is kept short on purpose: anything else falls to the
 * ASCII-only rule, and a long table would make choices, such as how to spell Cyrillic, that depend on the language.
 */
const SPELLED_OUT: Readonly<Record<string, string>> = {
  '\u00DF': 'ss', // ß
  '\u1E9E': 'SS', // ẞ
  '\u00E6': 'ae', // æ
  '\u00C6': 'AE', // Æ
  '\u0153': 'oe', // œ
  '\u0152': 'OE', // Œ
  '\u00F8': 'o', // ø
  '\u00D8': 'O', // Ø
  '\u0111': 'd', // đ
  '\u0110': 'D', // Đ
  '\u00F0': 'd', // ð
  '\u00D0': 'D', // Ð
  '\u0142': 'l', // ł
  '\u0141': 'L', // Ł
  '\u00FE': 'th', // þ
  '\u00DE': 'TH', // Þ
  '\u0131': 'i', // dotless ı
  '\u0127': 'h', // ħ
  '\u0126': 'H', // Ħ
};

const SPELLED_OUT_PATTERN = new RegExp(`[${Object.keys(SPELLED_OUT).join('')}]`, 'gu');

/** Combining marks after a basic Latin letter: the accents of letters such as `é` once decomposed. */
const LATIN_ACCENTS = /([A-Za-z])\p{M}+/gu;
/** Characters that end a piece of a word: anything but letters, digits and the marks that belong to letters. */
const NOT_WORD = /[^\p{L}\p{N}\p{M}]+/u;
const NOT_ASCII_WORD = /[^A-Za-z0-9]+/;
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const NON_ASCII_LETTER_OR_DIGIT = /(?![A-Za-z0-9])[\p{L}\p{N}]/u;
/** Combining marks that do not follow a letter, such as the emoji variation selector or the keycap after `1`. */
const STRAY_MARKS = /(^|[^\p{L}\p{M}])\p{M}+/gu;

/**
 * Turns text into a slug for a URL: words joined by a separator, with accents removed from Latin letters.
 *
 * Words are split as the case converter splits them, at spaces, punctuation and changes of case, so `fooBar` is
 * `foo-bar`. Emoji and other symbols are dropped and end a word. With `asciiOnly`, letters from other scripts are
 * dropped the same way; without it they are kept, and only Latin letters lose their accents.
 */
export function slugify(text: string, options: SlugOptions = defaultOptions): Slug {
  let dropped = false;
  const words: string[] = [];
  for (const word of splitWords(text.normalize('NFC'))) {
    const plain = withoutLatinAccents(word.replace(SPELLED_OUT_PATTERN, (char) => SPELLED_OUT[char]));
    if (options.asciiOnly && NON_ASCII_LETTER_OR_DIGIT.test(plain)) dropped = true;
    const pieces = plain.split(options.asciiOnly ? NOT_ASCII_WORD : NOT_WORD);
    for (const piece of pieces) {
      if (!HAS_LETTER_OR_DIGIT.test(piece)) continue;
      words.push(options.lowercase ? lower(piece) : piece);
    }
  }
  return { ...shorten(words, options), dropped };
}

/** Removes the accents from Latin letters, and leaves the letters of other scripts whole. */
function withoutLatinAccents(word: string): string {
  return word.normalize('NFD').replace(LATIN_ACCENTS, '$1').normalize('NFC').replace(STRAY_MARKS, '$1');
}

/**
 * Lowercase, with a Greek sigma at the end of the word in its final form. `toLowerCase` does that in most engines,
 * but not in Hermes, which runs the app.
 */
function lower(word: string): string {
  const lowered = word.toLowerCase();
  return lowered.length > 1 ? lowered.replace(/\u03C3$/u, '\u03C2') : lowered;
}

/**
 * Joins the words, keeping only as many whole words as fit in `maxLength`. A first word longer than the limit on its
 * own is cut, since there is no word break to stop at. Lengths count characters as they appear, not UTF-16 units.
 */
function shorten(words: string[], { separator, maxLength }: SlugOptions): Omit<Slug, 'dropped'> {
  const full = words.join(separator);
  if (maxLength === null || length(full) <= maxLength) return { slug: full, shortened: false, cutWord: false };
  if (words.length === 0 || maxLength <= 0) return { slug: '', shortened: words.length > 0, cutWord: false };
  if (length(words[0]) > maxLength) {
    return { slug: Array.from(words[0]).slice(0, maxLength).join(''), shortened: true, cutWord: true };
  }
  let slug = words[0];
  for (const word of words.slice(1)) {
    const next = slug + separator + word;
    if (length(next) > maxLength) break;
    slug = next;
  }
  return { slug, shortened: true, cutWord: false };
}

function length(text: string): number {
  return Array.from(text).length;
}
