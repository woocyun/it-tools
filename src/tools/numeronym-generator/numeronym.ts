import { graphemes } from '@/text/graphemes';
import { splitWords } from '@/text/words';

export type NumeronymOptions = {
  /** Words with fewer characters than this are kept as they are. At least 4: a numeronym of three letters is no shorter. */
  minLength: number;
  /**
   * `parts` turns each part of a hyphenated or camelCase word into its own numeronym (`s3e-of-the-art`,
   * `K8sC5r`); `whole` turns the whole word into one (`s14t`, `K15r`).
   */
  split: 'parts' | 'whole';
};

export const DEFAULT_MIN_LENGTH = 4;
export const MIN_LENGTH_RANGE = { min: 4, max: 12 } as const;

export type NumeronymResult = {
  text: string;
  /** How many words or parts became numeronyms. */
  changed: number;
  /** How many words or parts with letters were kept because they are shorter than the minimum length. */
  short: number;
};

/** Well-known numeronyms, shown as examples. */
export const WELL_KNOWN: readonly { numeronym: string; word: string; meaning: string }[] = [
  { numeronym: 'i18n', word: 'internationalization', meaning: 'Making software work in any language and region' },
  { numeronym: 'l10n', word: 'localization', meaning: 'Adapting software to one language and region' },
  { numeronym: 'a11y', word: 'accessibility', meaning: 'Making software usable by everyone, including with disabilities' },
  { numeronym: 'g11n', word: 'globalization', meaning: 'Internationalization and localization together' },
  { numeronym: 'K8s', word: 'Kubernetes', meaning: 'The container orchestration system' },
  { numeronym: 'o11y', word: 'observability', meaning: 'Understanding a system from its logs, metrics and traces' },
  { numeronym: 'e13n', word: 'externalization', meaning: 'Moving strings out of code so they can be translated' },
  { numeronym: 'p13n', word: 'personalization', meaning: 'Tailoring content to each user' },
  { numeronym: 'c14n', word: 'canonicalization', meaning: 'Bringing data into one standard form' },
  { numeronym: 'm17n', word: 'multilingualization', meaning: 'Supporting several languages at once' },
  { numeronym: 'v12n', word: 'virtualization', meaning: 'Running virtual machines on shared hardware' },
];

/** Spaces, punctuation, symbols and control characters: what separates words, as in `src/text/words.ts`. */
const SEPARATOR = /^[\p{Z}\p{P}\p{Sm}\p{Sc}\p{Cc}^`\u200B\uFEFF]/u;
const HYPHEN = /^[-\u2010\u2011]$/u;
const APOSTROPHE = /^['\u2019]$/u;
const LETTER = /\p{L}/u;

/**
 * The numeronym of one word: its first character, the number of characters between, and its last character.
 * Characters are graphemes, so an emoji or a letter with combining accents counts as one. Words shorter than
 * `minLength`, or with no letters (numbers, emoji), are returned unchanged.
 */
export function numeronym(word: string, minLength = DEFAULT_MIN_LENGTH): string {
  const chars = graphemes(word);
  if (chars.length < Math.max(MIN_LENGTH_RANGE.min, minLength) || !LETTER.test(word)) return word;
  return `${chars[0]}${chars.length - 2}${chars[chars.length - 1]}`;
}

/** Turns every word of `text` into a numeronym, keeping spaces, punctuation and line breaks as they are. */
export function numeronymText(text: string, options: NumeronymOptions): NumeronymResult {
  const minLength = Math.max(MIN_LENGTH_RANGE.min, Math.floor(options.minLength));
  let changed = 0;
  let short = 0;

  function convert(word: string): string {
    const result = numeronym(word, minLength);
    if (result !== word) changed++;
    else if (LETTER.test(word)) short++;
    return result;
  }

  let output = '';
  for (const token of tokenize(text, options.split === 'whole')) {
    if (!token.word) {
      output += token.text;
    } else if (options.split === 'whole') {
      output += convert(token.text);
    } else {
      output += splitParts(token.text)
        .map((part) => (part.word ? convert(part.text) : part.text))
        .join('');
    }
  }
  return { text: output, changed, short };
}

type Token = { text: string; word: boolean };

/**
 * Splits text into words and the characters between them. An apostrophe between two letters stays in the word
 * (`don't`); with `joinHyphens`, so does a hyphen between two word characters (`state-of-the-art`).
 */
function tokenize(text: string, joinHyphens: boolean): Token[] {
  const chars = graphemes(text);
  const tokens: Token[] = [];
  const isWordChar = (char: string | undefined) => char !== undefined && !SEPARATOR.test(char);

  for (let index = 0; index < chars.length; index++) {
    const char = chars[index];
    let word = isWordChar(char);
    if (!word && index > 0 && isWordChar(chars[index - 1]) && isWordChar(chars[index + 1])) {
      if (APOSTROPHE.test(char) && LETTER.test(chars[index - 1]) && LETTER.test(chars[index + 1])) word = true;
      if (joinHyphens && HYPHEN.test(char)) word = true;
    }
    const last = tokens[tokens.length - 1];
    if (last && last.word === word) last.text += char;
    else tokens.push({ text: char, word });
  }
  return tokens;
}

/**
 * Splits one word into its camelCase parts, as `splitWords` does (`XMLHttpRequest` is `XML`, `Http`, `Request`),
 * keeping every character of the word: an apostrophe stays in the part it is in.
 */
function splitParts(word: string): Token[] {
  const pieces = splitWords(word);
  if (pieces.length <= 1) return [{ text: word, word: true }];

  const chars = Array.from(word);
  const parts: Token[] = [];
  let index = 0;
  for (const piece of pieces) {
    let text = '';
    for (const pieceChar of Array.from(piece)) {
      // Characters splitWords dropped, such as an apostrophe, stay where they are.
      while (index < chars.length && chars[index] !== pieceChar) text += chars[index++];
      text += chars[index++] ?? '';
    }
    parts.push({ text, word: true });
  }
  if (index < chars.length) parts[parts.length - 1].text += chars.slice(index).join('');
  return parts;
}
