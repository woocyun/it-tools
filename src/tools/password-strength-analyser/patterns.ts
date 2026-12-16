import { COMMON_PASSWORDS } from './common-passwords';
import { ENDING_GUESSES, everydayWords, MIN_WORD_LENGTH, wordBase } from './words';

/**
 * A part of the password that a guesser would try early, with the number of guesses it takes to reach it.
 *
 * `start` and `end` count characters (code points), not UTF-16 units: `end` is exclusive.
 */
export type Match = { start: number; end: number; token: string; guesses: number } & (
  | {
      kind: 'common';
      /** The list entry, lowercase, as it reads after undoing look-alike swaps and reversal. */
      word: string;
      /** 1 for the most common password on the list. */
      rank: number;
      /** Some characters were look-alike symbols, such as `@` for `a`. */
      leet: boolean;
      reversed: boolean;
    }
  | {
      kind: 'word';
      /** The listed word, lowercase, before any ending such as `-ing` or `-s`. */
      word: string;
      leet: boolean;
      /** The word carries an ending, such as `-ing` or `-s`. */
      ending: boolean;
    }
  | {
      /** Letters that read like a word or name that is not on the bundled list. */
      kind: 'wordlike';
    }
  | { kind: 'repeat'; unit: string; count: number }
  | { kind: 'sequence'; order: 'alphabetical' | 'numeric'; descending: boolean }
  | { kind: 'keyboard' }
  | { kind: 'year' }
  | { kind: 'date' }
);

export type MatchKind = Match['kind'];

/** Guesses for a part that one detector found, given how a guesser would try that part. */
type Guesses = number;

// ----- Common passwords -----

let commonRanks: Map<string, number> | undefined;
let longestCommon = 0;

/** Parses the bundled list on first use, so opening the app does not pay for it. */
function getCommonRanks(): Map<string, number> {
  if (commonRanks) return commonRanks;
  commonRanks = new Map();
  for (const word of COMMON_PASSWORDS.join(' ').split(' ')) {
    if (!commonRanks.has(word)) commonRanks.set(word, commonRanks.size + 1);
    longestCommon = Math.max(longestCommon, word.length);
  }
  return commonRanks;
}

/** How many passwords the bundled list holds. */
export function commonPasswordCount(): number {
  return getCommonRanks().size;
}

/** The 1-based rank of a password on the bundled list, ignoring case, or `undefined` when it is not on it. */
export function commonPasswordRank(password: string): number | undefined {
  return getCommonRanks().get(password.toLowerCase());
}

/** Look-alike symbols and the letters they stand for. */
const LEET: Readonly<Record<string, readonly string[]>> = {
  '4': ['a'],
  '@': ['a'],
  '8': ['b'],
  '(': ['c'],
  '{': ['c'],
  '[': ['c'],
  '<': ['c'],
  '3': ['e'],
  '6': ['g'],
  '9': ['g'],
  '1': ['i', 'l'],
  '!': ['i'],
  '|': ['i', 'l'],
  '0': ['o'],
  '$': ['s'],
  '5': ['s'],
  '7': ['t'],
  '+': ['t'],
  '2': ['z'],
};

/** Readings of a lowercase token with look-alike symbols turned back into letters. At most `limit` of them. */
function unleet(lower: string, limit = 32): string[] {
  let readings = [''];
  for (const char of lower) {
    const letters = LEET[char];
    if (!letters) {
      readings = readings.map((reading) => reading + char);
      continue;
    }
    if (readings.length * letters.length > limit) return [];
    readings = readings.flatMap((reading) => letters.map((letter) => reading + letter));
  }
  return readings;
}

/** Binomial coefficient, small arguments only. */
function choose(n: number, k: number): number {
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - i + 1)) / i;
  return result;
}

/**
 * How many ways of capitalising a word a guesser tries before reaching this one. All lowercase comes first, then a
 * capital at the start or the end, or all capitals; any other mix counts every placement of that many capitals.
 */
export function capitalisationGuesses(token: string): Guesses {
  const letters = Array.from(token).filter((char) => char.toLowerCase() !== char.toUpperCase());
  const upper = letters.filter((char) => char !== char.toLowerCase()).length;
  const lower = letters.length - upper;
  if (upper === 0) return 1;
  const first = letters[0] !== letters[0].toLowerCase();
  const last = letters[letters.length - 1] !== letters[letters.length - 1].toLowerCase();
  if (lower === 0 || (upper === 1 && (first || last))) return 2;
  let total = 0;
  for (let i = 1; i <= Math.min(upper, lower); i++) total += choose(letters.length, i);
  return total;
}

/** Finds entries of the common-password list, also spelled backwards or with look-alike symbols. */
export function findCommonPasswords(chars: readonly string[]): Match[] {
  const ranks = getCommonRanks();
  const matches: Match[] = [];
  const n = chars.length;
  for (let start = 0; start < n; start++) {
    for (let end = start + 1; end <= Math.min(n, start + longestCommon); end++) {
      const length = end - start;
      // Short entries turn up by chance inside anything; they count only as the whole password.
      if (length < 4 && !(start === 0 && end === n)) continue;
      const token = chars.slice(start, end).join('');
      const lower = token.toLowerCase();
      const capitals = capitalisationGuesses(token);
      const candidates: { word: string; leet: boolean; reversed: boolean; extra: number }[] = [];
      candidates.push({ word: lower, leet: false, reversed: false, extra: 1 });
      const backwards = Array.from(lower).reverse().join('');
      if (backwards !== lower) candidates.push({ word: backwards, leet: false, reversed: true, extra: 2 });
      // A token with no letters at all is a number, not a word in disguise.
      if (/[a-z]/.test(lower)) {
        const swaps = Array.from(lower).filter((char) => LEET[char]).length;
        if (swaps > 0) {
          for (const reading of unleet(lower)) {
            candidates.push({ word: reading, leet: true, reversed: false, extra: 2 ** swaps });
          }
        }
      }
      let best: Match | undefined;
      for (const { word, leet, reversed, extra } of candidates) {
        const rank = ranks.get(word);
        if (rank === undefined) continue;
        const guesses = rank * capitals * extra;
        if (!best || guesses < best.guesses) {
          best = { kind: 'common', start, end, token, guesses, word, rank, leet, reversed };
        }
      }
      if (best) matches.push(best);
    }
  }
  return matches;
}

// ----- Words -----

/** Characters people put between words, such as `blue-sky` or `blue sky`. One after a word is counted with it. */
const WORD_SEPARATORS = new Set([' ', '-', '_', '.']);

/** A match, and a copy of it that also takes a separator right after it. */
function withSeparator(match: Match, chars: readonly string[]): Match[] {
  const next = chars[match.end];
  if (next === undefined || !WORD_SEPARATORS.has(next)) return [match];
  return [
    match,
    { ...match, end: match.end + 1, token: match.token + next, guesses: match.guesses * WORD_SEPARATORS.size },
  ];
}

/**
 * Finds everyday words, in any common capitalization, with an ending such as `-ing` or `-s`, and with look-alike
 * symbols swapped in. A word costs as many guesses as the bundled list holds, times the variations a guesser tries.
 */
export function findWords(chars: readonly string[]): Match[] {
  const listSize = everydayWords().size;
  const matches: Match[] = [];
  const n = chars.length;
  // Long enough for every listed word with an ending.
  const longest = 20;
  // A word runs over letters and look-alike symbols only.
  const wordChar = chars.map((char) => /^[a-z]$/i.test(char) || LEET[char] !== undefined);
  for (let start = 0; start < n; start++) {
    let reach = start;
    while (reach < Math.min(n, start + longest) && wordChar[reach]) reach++;
    for (let end = start + MIN_WORD_LENGTH; end <= reach; end++) {
      const token = chars.slice(start, end).join('');
      const lower = token.toLowerCase();
      if (!/[a-z]/.test(lower)) continue;
      const capitals = capitalisationGuesses(token);
      const swaps = Array.from(lower).filter((char) => LEET[char]).length;
      const readings: { word: string; leet: boolean }[] = /^[a-z]+$/.test(lower)
        ? [{ word: lower, leet: false }]
        : swaps > 0
          ? unleet(lower)
              .filter((reading) => /^[a-z]+$/.test(reading))
              .map((reading) => ({ word: reading, leet: true }))
          : [];
      let best: Match | undefined;
      for (const { word, leet } of readings) {
        const found = wordBase(word);
        if (!found) continue;
        const guesses = listSize * capitals * (found.ending ? ENDING_GUESSES : 1) * (leet ? 2 ** swaps : 1);
        if (!best || guesses < best.guesses) {
          best = { kind: 'word', start, end, token, guesses, word: found.base, leet, ending: found.ending };
        }
      }
      if (best) matches.push(...withSeparator(best, chars));
    }
  }
  return matches;
}

/** Shorter runs of letters are left to the other detectors and to random characters. */
const MIN_WORDLIKE_LENGTH = 5;

/**
 * Longer runs are covered by several matches, which costs about the same per letter. The limit keeps the analysis
 * quick on every keystroke.
 */
const MAX_WORDLIKE_LENGTH = 16;

/**
 * log10 of the guesses per letter of a word the bundled list does not hold. Words run to about 5 to 9 letters, and
 * a guesser's list of words and names holds about 10^5 to 10^7 of them, so a letter is worth about 0.75 of a power
 * of ten: much less than a random lowercase letter (log10 26, about 1.41).
 */
const WORDLIKE_LOG10_PER_LETTER = 0.75;

/** The least an unknown word costs: about the size of a large dictionary. */
const WORDLIKE_MIN_GUESSES = 1e5;

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y']);

/** The least share of vowels (y included) in letters that read like a word. Random letters have about 23%. */
const MIN_VOWEL_SHARE = 0.28;

/** The same for letters read through look-alike symbols, which random characters would otherwise pass too often. */
const MIN_LEET_VOWEL_SHARE = 1 / 3;

/**
 * Whether lowercase letters read like a word or name: about as many vowels as English words have, no long run of
 * consonants, and no letter three times in a row. Random letters seldom pass; when they do, the estimate is lower
 * than it could be, which errs on the safe side.
 */
export function readsLikeWord(lower: string, minVowelShare = MIN_VOWEL_SHARE): boolean {
  if (!/^[a-z]+$/.test(lower)) return false;
  let vowels = 0;
  let consonantRun = 0;
  for (let i = 0; i < lower.length; i++) {
    const char = lower[i];
    if (VOWELS.has(char)) {
      vowels++;
      consonantRun = 0;
    } else if (++consonantRun > 4) {
      return false;
    }
    if (i >= 2 && char === lower[i - 1] && char === lower[i - 2]) return false;
  }
  const share = vowels / lower.length;
  return share >= minVowelShare && share <= 0.7;
}

/** At most this share of an unknown word's characters can be look-alike symbols, as in `Tr0ub4dor`. */
const WORDLIKE_MAX_LEET_SHARE = 1 / 3;

/**
 * Finds runs of letters that read like a word or name the bundled list does not hold, such as `quarterly` or a
 * surname, also with a few look-alike symbols swapped in. They are estimated per letter, as a guesser with a larger
 * dictionary would reach them.
 */
export function findWordlike(chars: readonly string[]): Match[] {
  const matches: Match[] = [];
  const n = chars.length;
  for (let start = 0; start < n; start++) {
    if (!/^[a-z]$/i.test(chars[start])) continue;
    let swaps = 0;
    for (let end = start + 1; end <= Math.min(n, start + MAX_WORDLIKE_LENGTH); end++) {
      const char = chars[end - 1];
      if (LEET[char]) swaps++;
      else if (!/^[a-z]$/i.test(char)) break;
      const length = end - start;
      if (length < MIN_WORDLIKE_LENGTH || swaps > length * WORDLIKE_MAX_LEET_SHARE) continue;
      const token = chars.slice(start, end).join('');
      const lower = token.toLowerCase();
      const wordlike =
        swaps === 0
          ? readsLikeWord(lower)
          : unleet(lower).some((reading) => readsLikeWord(reading, MIN_LEET_VOWEL_SHARE));
      if (!wordlike) continue;
      const guesses =
        Math.max(WORDLIKE_MIN_GUESSES, 10 ** (WORDLIKE_LOG10_PER_LETTER * length)) *
        capitalisationGuesses(token) *
        2 ** swaps;
      matches.push(...withSeparator({ kind: 'wordlike', start, end, token, guesses }, chars));
    }
  }
  return matches;
}

// ----- Repeats -----

/**
 * Finds runs of one character (`aaaa`, three or more) and of a group repeated back to back (`abcabc`). `unitGuesses`
 * estimates the repeated group on its own: the whole run then costs that many guesses times the number of repeats.
 */
export function findRepeats(chars: readonly string[], unitGuesses: (unit: string) => Guesses): Match[] {
  const matches: Match[] = [];
  const n = chars.length;
  for (let start = 0; start < n; ) {
    let end = start + 1;
    while (end < n && chars[end] === chars[start]) end++;
    if (end - start >= 3) {
      const count = end - start;
      matches.push({
        kind: 'repeat',
        start,
        end,
        token: chars.slice(start, end).join(''),
        guesses: characterPool(chars[start]) * count,
        unit: chars[start],
        count,
      });
    }
    start = end;
  }

  for (let start = 0; start < n; start++) {
    for (let size = 2; start + size * 2 <= n; size++) {
      const unit = chars.slice(start, start + size);
      if (unit.every((char) => char === unit[0])) continue;
      let count = 1;
      while (start + (count + 1) * size <= n && sameRun(chars, start, start + count * size, size)) count++;
      if (count < 2) continue;
      // Only the longest run from each start: `abab` inside `ababab` adds nothing.
      if (start >= size && sameRun(chars, start - size, start, size)) continue;
      const end = start + count * size;
      const unitText = unit.join('');
      matches.push({
        kind: 'repeat',
        start,
        end,
        token: chars.slice(start, end).join(''),
        guesses: unitGuesses(unitText) * count,
        unit: unitText,
        count,
      });
    }
  }
  return matches;
}

function sameRun(chars: readonly string[], a: number, b: number, size: number): boolean {
  for (let i = 0; i < size; i++) if (chars[a + i] !== chars[b + i]) return false;
  return true;
}

// ----- Sequences -----

type SequenceClass = 'lower' | 'upper' | 'digit';

function sequenceClass(char: string): SequenceClass | null {
  if (char >= 'a' && char <= 'z') return 'lower';
  if (char >= 'A' && char <= 'Z') return 'upper';
  if (char >= '0' && char <= '9') return 'digit';
  return null;
}

/** Finds three or more letters or digits in a row, going up or down by one: `abcd`, `4321`, `XYZ`. */
export function findSequences(chars: readonly string[]): Match[] {
  const matches: Match[] = [];
  const n = chars.length;
  for (let start = 0; start < n - 2; ) {
    const kind = sequenceClass(chars[start]);
    const step = chars[start + 1].charCodeAt(0) - chars[start].charCodeAt(0);
    if (!kind || (step !== 1 && step !== -1) || sequenceClass(chars[start + 1]) !== kind) {
      start++;
      continue;
    }
    let end = start + 2;
    while (
      end < n &&
      sequenceClass(chars[end]) === kind &&
      chars[end].charCodeAt(0) - chars[end - 1].charCodeAt(0) === step
    ) {
      end++;
    }
    if (end - start >= 3) {
      const first = chars[start];
      const obvious = 'aAzZ019'.includes(first);
      const starts = obvious ? 4 : kind === 'digit' ? 10 : 26;
      const descending = step === -1;
      matches.push({
        kind: 'sequence',
        start,
        end,
        token: chars.slice(start, end).join(''),
        guesses: starts * (end - start) * (descending ? 2 : 1),
        order: kind === 'digit' ? 'numeric' : 'alphabetical',
        descending,
      });
      start = end - 1;
    } else {
      start++;
    }
  }
  return matches;
}

// ----- Keyboard rows -----

/** A US keyboard, row by row, without and with Shift. */
const KEY_ROWS = ['`1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./'];
const SHIFTED_ROWS = ['~!@#$%^&*()_+', 'QWERTYUIOP{}|', 'ASDFGHJKL:"', 'ZXCVBNM<>?'];
const KEY_COUNT = KEY_ROWS.join('').length;

const KEYS = new Map<string, { row: number; column: number; shifted: boolean }>();
KEY_ROWS.forEach((row, index) =>
  Array.from(row).forEach((char, column) => KEYS.set(char, { row: index, column, shifted: false })),
);
SHIFTED_ROWS.forEach((row, index) =>
  Array.from(row).forEach((char, column) => KEYS.set(char, { row: index, column, shifted: true })),
);

/** Finds four or more neighbouring keys along one keyboard row, either way: `qwerty`, `asdf`, `0987`, `!@#$`. */
export function findKeyboardRuns(chars: readonly string[]): Match[] {
  const matches: Match[] = [];
  const n = chars.length;
  for (let start = 0; start < n - 1; ) {
    const first = KEYS.get(chars[start]);
    const second = KEYS.get(chars[start + 1]);
    const step = first && second && first.row === second.row ? second.column - first.column : 0;
    if (!first || (step !== 1 && step !== -1)) {
      start++;
      continue;
    }
    let end = start + 2;
    let previous = second!;
    for (; end < n; end++) {
      const key = KEYS.get(chars[end]);
      if (!key || key.row !== first.row || key.column - previous.column !== step) break;
      previous = key;
    }
    if (end - start >= 4) {
      const keys = chars.slice(start, end).map((char) => KEYS.get(char)!);
      const shifted = keys.filter((key) => key.shifted).length;
      const shiftGuesses = shifted === 0 || shifted === keys.length ? 1 : 2;
      matches.push({
        kind: 'keyboard',
        start,
        end,
        token: chars.slice(start, end).join(''),
        guesses: KEY_COUNT * 2 * (end - start) * shiftGuesses,
      });
      start = end - 1;
    } else {
      start++;
    }
  }
  return matches;
}

// ----- Years and dates -----

export const FIRST_YEAR = 1900;
export const LAST_YEAR = 2039;
/** A guesser tries every year in the range. */
const YEAR_GUESSES = LAST_YEAR - FIRST_YEAR + 1;
/** Every day of every year in the range, and of every two-digit year. */
const DATE_GUESSES = 366 * YEAR_GUESSES;
/** A date written with separators could have used any of a handful of them. */
const SEPARATOR_GUESSES = 4;

function isYear(text: string): boolean {
  const year = Number(text);
  return text.length === 4 && year >= FIRST_YEAR && year <= LAST_YEAR;
}

function isDate(day: string, month: string, year: string): boolean {
  if (!(year.length === 2 || isYear(year))) return false;
  const d = Number(day);
  const m = Number(month);
  return day.length <= 2 && month.length <= 2 && d >= 1 && d <= 31 && m >= 1 && m <= 12;
}

/** Reads a run of digits, with or without one kind of separator, as a date in day-month-year, month-day-year or year-month-day order. */
function readsAsDate(token: string): boolean {
  const separated = /^(\d{1,4})([-/._ ])(\d{1,2})\2(\d{1,4})$/.exec(token);
  if (separated) {
    const [, a, , b, c] = separated;
    return isDate(a, b, c) || isDate(b, a, c) || (a.length === 4 && isDate(c, b, a));
  }
  if (!/^\d+$/.test(token)) return false;
  if (token.length === 8) {
    const [p, q, y] = [token.slice(0, 2), token.slice(2, 4), token.slice(4)];
    return isDate(p, q, y) || isDate(q, p, y) || isDate(token.slice(6), token.slice(4, 6), token.slice(0, 4));
  }
  if (token.length === 6) {
    const [p, q, r] = [token.slice(0, 2), token.slice(2, 4), token.slice(4)];
    return isDate(p, q, r) || isDate(q, p, r) || isDate(r, q, p);
  }
  return false;
}

/** Finds years from 1900 to 2039 (`1990`) and dates (`31121990`, `12/31/90`, `1990-12-31`). */
export function findDates(chars: readonly string[]): Match[] {
  const matches: Match[] = [];
  const n = chars.length;
  for (let start = 0; start < n; start++) {
    for (let end = start + 4; end <= Math.min(n, start + 10); end++) {
      const token = chars.slice(start, end).join('');
      if (isYear(token)) {
        matches.push({ kind: 'year', start, end, token, guesses: YEAR_GUESSES });
      } else if (readsAsDate(token)) {
        const separated = !/^\d+$/.test(token);
        matches.push({
          kind: 'date',
          start,
          end,
          token,
          guesses: DATE_GUESSES * (separated ? SEPARATOR_GUESSES : 1),
        });
      }
    }
  }
  return matches;
}

// ----- Character classes -----

export type CharacterClass = 'lowercase' | 'uppercase' | 'digits' | 'symbols' | 'other';

/** Sizes of the pools a guesser draws each character from, for characters that fit no pattern. */
export const CLASS_SIZES: Readonly<Record<CharacterClass, number>> = {
  lowercase: 26,
  uppercase: 26,
  digits: 10,
  // Printable ASCII punctuation and the space.
  symbols: 33,
  // A guess at the letters and symbols of other scripts that someone might type.
  other: 100,
};

export function characterClass(char: string): CharacterClass {
  if (char >= 'a' && char <= 'z') return 'lowercase';
  if (char >= 'A' && char <= 'Z') return 'uppercase';
  if (char >= '0' && char <= '9') return 'digits';
  if (char.length === 1 && char.charCodeAt(0) >= 0x20 && char.charCodeAt(0) < 0x7f) return 'symbols';
  return 'other';
}

function characterPool(char: string): number {
  return CLASS_SIZES[characterClass(char)];
}
