/**
 * Splits text into words, keeping each word's letters as typed.
 *
 * - Spaces, punctuation and symbols such as `_ - . / + $` separate words and are dropped. Emoji and other pictographs
 *   are not separators: they stay as words, or as part of the word they touch.
 * - An apostrophe between two letters is dropped and does not end the word: `don't` becomes `dont`.
 * - A new word starts at an uppercase letter that follows a lowercase letter, a digit or a character without case,
 *   such as a Chinese character or an emoji: `fooBar` is `foo` and `Bar`.
 * - In a run of uppercase letters, the last one starts a new word when a lowercase letter follows it, so acronyms
 *   split off: `XMLHttpRequest` is `XML`, `Http` and `Request`.
 * - Digits never start a word of their own. They stay with the letters before them: `version2Update` is `version2`
 *   and `Update`, and `base64Encode` is `base64` and `Encode`. Digits at the start of a word stay with the letters
 *   after them: `2FA`, `3D` and `2fa` are one word each.
 * - Combining marks, such as an accent written as a separate character, belong to the letter before them.
 *
 * Line breaks separate words like spaces do. To keep lines apart, split the text into lines first.
 */
export function splitWords(text: string): string[] {
  const chars = Array.from(text);
  const words: string[] = [];
  let word = '';
  // The kind of the last character in `word` that is not a combining mark, and that character.
  let previous: Kind | null = null;
  let previousChar = '';
  // Whether `word` has anything but digits and combining marks.
  let hasLetters = false;

  function endWord() {
    if (word !== '') words.push(word);
    word = '';
    previous = null;
    previousChar = '';
    hasLetters = false;
  }

  for (let index = 0; index < chars.length; index++) {
    const char = chars[index];
    if (MARK.test(char)) {
      word += char;
      continue;
    }
    if (APOSTROPHE.test(char) && LETTER.test(previousChar) && LETTER.test(chars[index + 1] ?? '')) {
      continue;
    }
    if (SEPARATOR.test(char)) {
      endWord();
      continue;
    }
    const kind = kindOf(char);
    if (kind === 'upper' && previous !== null) {
      const startsWord =
        previous === 'upper'
          ? // The last capital of an acronym, before a lowercase letter.
            kindAfter(chars, index) === 'lower'
          : // After a lowercase letter, a character without case, or digits that follow letters.
            previous !== 'digit' || hasLetters;
      if (startsWord) endWord();
    }
    word += char;
    previous = kind;
    previousChar = char;
    if (kind !== 'digit') hasLetters = true;
  }
  endWord();
  return words;
}

type Kind = 'upper' | 'lower' | 'digit' | 'other';

/** Uppercase and titlecase letters, such as the single character `ǅ`. */
const UPPER = /[\p{Lu}\p{Lt}]/u;
const LOWER = /\p{Ll}/u;
const DIGIT = /\p{N}/u;
const LETTER = /\p{L}/u;
const MARK = /\p{M}/u;
const APOSTROPHE = /['\u2019]/u;

/**
 * Spaces, line breaks, punctuation, maths and currency symbols, control characters, the zero-width space and the
 * byte order mark. `^` and `` ` `` are listed on their own because their category, modifier symbols, also holds the
 * emoji skin tones.
 */
const SEPARATOR = /[\p{Z}\p{P}\p{Sm}\p{Sc}\p{Cc}^`\u200B\uFEFF]/u;

function kindOf(char: string): Kind {
  if (UPPER.test(char)) return 'upper';
  if (LOWER.test(char)) return 'lower';
  if (DIGIT.test(char)) return 'digit';
  return 'other';
}

/** The kind of the next character after `index` that is not a combining mark, or null at a separator or the end. */
function kindAfter(chars: string[], index: number): Kind | null {
  for (let next = index + 1; next < chars.length; next++) {
    const char = chars[next];
    if (MARK.test(char)) continue;
    if (SEPARATOR.test(char)) return null;
    return kindOf(char);
  }
  return null;
}
