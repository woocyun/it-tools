import {
  CLASS_SIZES,
  characterClass,
  commonPasswordCount,
  findCommonPasswords,
  findDates,
  findKeyboardRuns,
  findRepeats,
  findSequences,
  findWordlike,
  findWords,
  type CharacterClass,
  type Match,
} from './patterns';

/** The order character classes are listed in. */
export const CHARACTER_CLASSES: readonly CharacterClass[] = ['lowercase', 'uppercase', 'digits', 'symbols', 'other'];

export const CLASS_NAMES: Readonly<Record<CharacterClass, string>> = {
  lowercase: 'Lowercase letters',
  uppercase: 'Capital letters',
  digits: 'Digits',
  symbols: 'Symbols',
  other: 'Other characters',
};

export type Rating = 'very-weak' | 'weak' | 'fair' | 'strong' | 'very-strong';

export const RATINGS: readonly Rating[] = ['very-weak', 'weak', 'fair', 'strong', 'very-strong'];

export const RATING_TEXT: Readonly<Record<Rating, { label: string; description: string }>> = {
  'very-weak': { label: 'Very weak', description: 'Would be guessed almost at once.' },
  weak: { label: 'Weak', description: 'Would fall quickly once an attacker can guess offline.' },
  fair: { label: 'Fair', description: 'Holds against slow guessing, but not a fast offline attack.' },
  strong: {
    label: 'Strong',
    description: 'Would take a long time to guess, even offline, if it is as random as this check can tell.',
  },
  'very-strong': {
    label: 'Very strong',
    description: 'Too many guesses for an attack to get through, if it is as random as this check can tell.',
  },
};

/** The rating a number of guesses earns, by its power of ten: under 10^6 is very weak, 10^18 and up very strong. */
const RATING_LIMITS: readonly [number, Rating][] = [
  [6, 'very-weak'],
  [10, 'weak'],
  [14, 'fair'],
  [18, 'strong'],
];

export type AttackSpeed = { id: string; label: string; detail: string; perSecond: number };

export const ATTACK_SPEEDS: readonly AttackSpeed[] = [
  {
    id: 'online',
    label: 'Online, throttled',
    detail: '10 guesses a second against a login that limits attempts',
    perSecond: 10,
  },
  {
    id: 'offline-slow',
    label: 'Offline, slow hash',
    detail: '10,000 guesses a second against a stolen bcrypt or scrypt hash',
    perSecond: 1e4,
  },
  {
    id: 'offline-fast',
    label: 'Offline, fast hash',
    detail: '10 billion guesses a second against a stolen MD5 or SHA-1 hash on GPUs',
    perSecond: 1e10,
  },
];

/**
 * Passwords longer than this are analysed up to here and the rest is left out, which can only lower the estimate.
 * It keeps the analysis quick enough to run on every keystroke, and a password this long is strong unless its first
 * part already repeats itself.
 */
export const MAX_ANALYSED_LENGTH = 100;

export type Analysis = {
  /** In characters (code points), not UTF-16 units. */
  length: number;
  /** The password was longer than `MAX_ANALYSED_LENGTH` and only its start was analysed. */
  truncated: boolean;
  classes: ReadonlySet<CharacterClass>;
  /** Base-10 logarithm of the estimated number of guesses. Guesses can exceed what a number holds. */
  log10Guesses: number;
  /** The same estimate in bits: log2 of the guesses. */
  entropyBits: number;
  rating: Rating;
  /** The patterns the estimate is built on, in order through the password. */
  matches: readonly Match[];
  /** Short sentences about what makes the password easier to guess, most telling first. */
  weaknesses: readonly Weakness[];
};

export type Weakness = {
  /** Quotes the part of the password it is about. */
  revealed: string;
  /** Says the same without quoting the password, for when it is hidden. */
  hidden: string;
};

const LOG2_10 = Math.log2(10);

function log10Factorial(k: number): number {
  let total = 0;
  for (let i = 2; i <= k; i++) total += Math.log10(i);
  return total;
}

/** The size of the pool a guesser would draw each character of this password from, given the classes it uses. */
export function poolSize(classes: Iterable<CharacterClass>): number {
  let size = 0;
  for (const kind of classes) size += CLASS_SIZES[kind];
  return size;
}

type Estimate = { log10Guesses: number; matches: Match[] };

/**
 * Estimates the guesses for a password as the cheapest way to build it from patterns and random characters.
 *
 * A way of splitting it into k parts costs the product of each part's guesses, times k! for the order a guesser
 * tries such combinations in. A random character costs the size of the password's character pool. The result is
 * never more than trying every string of that pool and length.
 */
function estimate(chars: readonly string[], depth = 0): Estimate {
  const m = chars.length;
  if (m === 0) return { log10Guesses: 0, matches: [] };
  const classes = new Set(chars.map(characterClass));
  const logPool = Math.log10(poolSize(classes));
  const naive = m * logPool;

  // A repeated group is estimated on its own; one level is enough to see `abcabc` as `abc` twice.
  const unitGuesses = new Map<string, number>();
  const guessUnit = (unit: string) => {
    if (depth > 0) return Infinity;
    let guesses = unitGuesses.get(unit);
    if (guesses === undefined) {
      guesses = 10 ** estimate(Array.from(unit), depth + 1).log10Guesses;
      unitGuesses.set(unit, guesses);
    }
    return guesses;
  };
  const matches = [
    ...findCommonPasswords(chars),
    ...findWords(chars),
    ...findWordlike(chars),
    ...findRepeats(chars, guessUnit),
    ...findSequences(chars),
    ...findKeyboardRuns(chars),
    ...findDates(chars),
  ].filter((match) => Number.isFinite(match.guesses));
  const endingAt: Match[][] = Array.from({ length: m + 1 }, () => []);
  for (const match of matches) endingAt[match.end].push(match);

  // cost[state][j * (m + 1) + k]: least log10 guesses to cover the first j characters in k parts, the last part
  // being random characters (state 0) or a pattern (state 1). Before anything, the "pattern" state holds 0 parts.
  const size = (m + 1) * (m + 1);
  const cost = [new Float64Array(size).fill(Infinity), new Float64Array(size).fill(Infinity)];
  const back = [new Int32Array(size).fill(-1), new Int32Array(size).fill(-1)];
  const at = (j: number, k: number) => j * (m + 1) + k;
  cost[1][at(0, 0)] = 0;

  for (let j = 1; j <= m; j++) {
    for (let k = 1; k <= j; k++) {
      // Another random character: extends a random part, or starts a new one.
      const extend = cost[0][at(j - 1, k)] + logPool;
      const begin = cost[1][at(j - 1, k - 1)] + logPool;
      if (extend <= begin) {
        cost[0][at(j, k)] = extend;
        back[0][at(j, k)] = 0;
      } else {
        cost[0][at(j, k)] = begin;
        back[0][at(j, k)] = 1;
      }
      // A pattern ending here, after either kind of part.
      endingAt[j].forEach((match, index) => {
        const logGuesses = Math.log10(Math.max(1, match.guesses));
        for (const state of [0, 1]) {
          const total = cost[state][at(match.start, k - 1)] + logGuesses;
          if (total < cost[1][at(j, k)]) {
            cost[1][at(j, k)] = total;
            back[1][at(j, k)] = index * 2 + state;
          }
        }
      });
    }
  }

  let best = Infinity;
  let bestState = 0;
  let bestK = 0;
  for (let k = 1; k <= m; k++) {
    for (const state of [0, 1]) {
      const total = cost[state][at(m, k)] + log10Factorial(k);
      if (total < best) {
        best = total;
        bestState = state;
        bestK = k;
      }
    }
  }
  if (!(best < naive)) return { log10Guesses: naive, matches: [] };

  const used: Match[] = [];
  let j = m;
  let k = bestK;
  let state = bestState;
  while (j > 0) {
    const pointer = back[state][at(j, k)];
    if (state === 0) {
      // A random character that began its part closes a part; one that extended a part does not.
      if (pointer === 1) k -= 1;
      state = pointer;
      j -= 1;
    } else {
      const match = endingAt[j][pointer >> 1];
      used.push(match);
      state = pointer & 1;
      j = match.start;
      k -= 1;
    }
  }
  return { log10Guesses: Math.max(0, best), matches: used.reverse() };
}

export function rate(log10Guesses: number): Rating {
  for (const [limit, rating] of RATING_LIMITS) if (log10Guesses < limit) return rating;
  return 'very-strong';
}

/**
 * The highest rating for a password with letters that read like a word the bundled list does not hold. Those are
 * estimated roughly, and a phrase, a name or a word of another language can be far easier to guess than estimated,
 * so such a password is never called out of reach.
 */
export const UNKNOWN_WORDS_MAX_RATING: Rating = 'strong';

function capRating(rating: Rating, matches: readonly Match[]): Rating {
  if (!matches.some((match) => match.kind === 'wordlike')) return rating;
  const most = RATINGS.indexOf(UNKNOWN_WORDS_MAX_RATING);
  return RATINGS.indexOf(rating) > most ? UNKNOWN_WORDS_MAX_RATING : rating;
}

/** Analyses a password. Returns `null` for an empty one. */
export function analysePassword(password: string): Analysis | null {
  const all = Array.from(password);
  if (all.length === 0) return null;
  const chars = all.slice(0, MAX_ANALYSED_LENGTH);
  const truncated = all.length > chars.length;
  const classes = new Set(all.map(characterClass));
  const { log10Guesses, matches } = estimate(chars);
  const weaknesses = describeWeaknesses(chars.length, classes, matches);
  if (truncated) {
    weaknesses.push(same(`Only the first ${MAX_ANALYSED_LENGTH} characters were analyzed.`));
  }
  return {
    length: all.length,
    truncated,
    classes,
    log10Guesses,
    entropyBits: log10Guesses * LOG2_10,
    rating: capRating(rate(log10Guesses), matches),
    matches,
    weaknesses,
  };
}

// ----- Wording -----

/** "3,000". Written out rather than through `Intl`, so it reads the same on every device. */
export function groupDigits(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, ',');
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${groupDigits(count)} ${count === 1 ? one : many}`;
}

function quote(text: string): string {
  return `'${text}'`;
}

function describeMatch(match: Match, whole: boolean): Weakness {
  const length = plural(match.end - match.start, 'character');
  switch (match.kind) {
    case 'common': {
      const how = match.leet
        ? ', with look-alike symbols swapped in'
        : match.reversed
          ? ', spelled backwards'
          : '';
      if (whole && !match.leet && !match.reversed) {
        const place = `number ${groupDigits(match.rank)} of the ${groupDigits(commonPasswordCount())} most common passwords`;
        return {
          revealed: `Is ${quote(match.word)}, ${place}.`,
          hidden: `Is ${place}.`,
        };
      }
      return {
        revealed: `Contains the common password ${quote(match.word)}${how}.`,
        hidden: `Contains a common password${how}.`,
      };
    }
    case 'word': {
      const how = match.leet ? ', with look-alike symbols swapped in' : '';
      return {
        revealed: `Contains the everyday word ${quote(match.ending ? match.token.trim() : match.word)}${how}.`,
        hidden: `Contains an everyday word${how}.`,
      };
    }
    case 'wordlike':
      return {
        revealed: `Contains ${quote(match.token.trim())}, which reads like a word or name. Words are guessed long before random letters.`,
        hidden: `Contains ${length} that read like a word or name. Words are guessed long before random letters.`,
      };
    case 'repeat':
      return match.unit.length === 1
        ? {
            revealed: `Repeats ${quote(match.unit)} ${match.count} times.`,
            hidden: `Repeats one character ${match.count} times.`,
          }
        : {
            revealed: `Repeats ${quote(match.unit)} ${match.count} times.`,
            hidden: `Repeats a group of ${plural(Array.from(match.unit).length, 'character')} ${match.count} times.`,
          };
    case 'sequence': {
      const order = `${match.descending ? 'reverse ' : ''}${match.order} order`;
      return {
        revealed: `Contains the sequence ${quote(match.token)}, in ${order}.`,
        hidden: `Contains ${length} in ${order}.`,
      };
    }
    case 'keyboard':
      return {
        revealed: `Contains ${quote(match.token)}, neighboring keys on a keyboard row.`,
        hidden: `Contains ${length} that are neighboring keys on a keyboard row.`,
      };
    case 'year':
      return { revealed: `Contains the year ${quote(match.token)}.`, hidden: 'Contains a year.' };
    case 'date':
      return { revealed: `Contains the date ${quote(match.token)}.`, hidden: 'Contains a date.' };
  }
}

const ONLY_CLASS: Readonly<Record<CharacterClass, string>> = {
  lowercase: 'Uses only lowercase letters.',
  uppercase: 'Uses only capital letters.',
  digits: 'Uses only digits.',
  symbols: 'Uses only symbols.',
  other: 'Uses only characters outside ASCII.',
};

/** Recommended at the least for a password that guards anything. */
export const SHORT_LENGTH = 12;

function same(text: string): Weakness {
  return { revealed: text, hidden: text };
}

export function describeWeaknesses(
  length: number,
  classes: ReadonlySet<CharacterClass>,
  matches: readonly Match[],
): Weakness[] {
  const result = matches.map((match) => describeMatch(match, match.start === 0 && match.end === length));
  if (length < SHORT_LENGTH) result.push(same(`Is only ${plural(length, 'character')} long.`));
  if (classes.size === 1) result.push(same(ONLY_CLASS[[...classes][0]]));
  return result;
}

// ----- Formatting -----

const SUPERSCRIPT_DIGITS = [0x2070, 0xb9, 0xb2, 0xb3, 0x2074, 0x2075, 0x2076, 0x2077, 0x2078, 0x2079].map((code) =>
  String.fromCharCode(code),
);
const TIMES = String.fromCharCode(0xd7);

function superscript(value: number): string {
  return String(value)
    .split('')
    .map((digit) => SUPERSCRIPT_DIGITS[Number(digit)])
    .join('');
}

/** "52,000" below a million, "3.4 x 10^14" above, written with a times sign and superscript digits. */
export function formatGuesses(log10Guesses: number): string {
  if (log10Guesses < 6) return groupDigits(10 ** log10Guesses);
  let exponent = Math.floor(log10Guesses);
  let mantissa = Math.round(10 ** (log10Guesses - exponent) * 10) / 10;
  if (mantissa >= 10) {
    mantissa = 1;
    exponent += 1;
  }
  return `${mantissa.toFixed(1)} ${TIMES} 10${superscript(exponent)}`;
}

export function formatBits(bits: number): string {
  return plural(Math.round(bits), 'bit');
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365.25 * DAY;
const MONTH = YEAR / 12;

/** How long `10^log10Guesses` guesses take at `perSecond`, in plain words. */
export function formatCrackTime(log10Guesses: number, perSecond: number): string {
  const log10Seconds = log10Guesses - Math.log10(perSecond);
  if (log10Seconds > 15 + Math.log10(YEAR)) return 'Billions of years or more';
  const seconds = 10 ** log10Seconds;
  if (seconds < 1) return 'Less than a second';
  const units: [number, string][] = [
    [YEAR, 'year'],
    [MONTH, 'month'],
    [DAY, 'day'],
    [HOUR, 'hour'],
    [MINUTE, 'minute'],
    [1, 'second'],
  ];
  for (const [unit, name] of units) {
    if (seconds < unit) continue;
    const count = Math.round(seconds / unit);
    if (unit === YEAR && count >= 1e9) return 'Billions of years or more';
    if (unit === YEAR && count >= 1e6) return 'Millions of years';
    if (unit === YEAR && count >= 1e3) return 'Thousands of years';
    return plural(count, name);
  }
  return 'Less than a second';
}
