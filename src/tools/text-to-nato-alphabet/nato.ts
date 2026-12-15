import { describeCharacter, describeText, symbolForName, type CharacterInfo } from '@/text/characters';
import { graphemes } from '@/text/graphemes';

/**
 * The spelling alphabet of ICAO Annex 10, Volume II, Chapter 5 (5.2.1.3, Figure 5-1), which the ITU Radio
 * Regulations repeat in Appendix 14. Alfa and Juliett are spelled that way on purpose, so that speakers of other
 * languages say them correctly.
 */
export const LETTER_WORDS: Readonly<Record<string, string>> = {
  a: 'Alfa',
  b: 'Bravo',
  c: 'Charlie',
  d: 'Delta',
  e: 'Echo',
  f: 'Foxtrot',
  g: 'Golf',
  h: 'Hotel',
  i: 'India',
  j: 'Juliett',
  k: 'Kilo',
  l: 'Lima',
  m: 'Mike',
  n: 'November',
  o: 'Oscar',
  p: 'Papa',
  q: 'Quebec',
  r: 'Romeo',
  s: 'Sierra',
  t: 'Tango',
  u: 'Uniform',
  v: 'Victor',
  w: 'Whiskey',
  x: 'X-ray',
  y: 'Yankee',
  z: 'Zulu',
};

/** The digits as written in English. */
export const DIGIT_WORDS: readonly string[] = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
];

/**
 * The pronunciations ICAO Annex 10 gives for 3, 4, 5 and 9 (Chapter 5, 5.2.1.4.3): TREE, FOW-er, FIFE and NIN-er.
 */
const RADIO_DIGITS: Readonly<Record<number, string>> = { 3: 'Tree', 4: 'Fower', 5: 'Fife' };
const NINER = 'Niner';

export type SpellOptions = {
  /** Puts Uppercase or Lowercase before each letter. */
  showCase: boolean;
  /** Spells 9 as Niner. */
  niner: boolean;
  /** Spells 3, 4 and 5 as Tree, Fower and Fife. */
  radioDigits: boolean;
};

export type SpelledCharacter = {
  /** The character as typed. */
  char: string;
  kind: CharacterInfo['kind'];
  /** How it is spelled. */
  spelled: string;
  /** For letters: whether accents were taken off to spell it. */
  accented: boolean;
};

/** Characters with no visible shape of their own, written as their code point. */
const INVISIBLE = /^[\p{C}\p{Z}]+$/u;

function codePoints(char: string): string {
  return Array.from(char, (c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

function spellCharacter(info: CharacterInfo, options: SpellOptions): SpelledCharacter {
  switch (info.kind) {
    case 'letter': {
      const casePrefix = options.showCase ? (info.upper ? 'Uppercase ' : 'Lowercase ') : '';
      const accent = info.accented ? ` (${info.char})` : '';
      return {
        char: info.char,
        kind: 'letter',
        spelled: casePrefix + LETTER_WORDS[info.base] + accent,
        accented: info.accented,
      };
    }
    case 'digit': {
      let word = DIGIT_WORDS[info.digit];
      if (options.radioDigits && RADIO_DIGITS[info.digit]) word = RADIO_DIGITS[info.digit];
      if (options.niner && info.digit === 9) word = NINER;
      return { char: info.char, kind: 'digit', spelled: word, accented: false };
    }
    case 'symbol':
      return { char: info.char, kind: 'symbol', spelled: `(${info.name})`, accented: false };
    case 'other':
      return {
        char: info.char,
        kind: 'other',
        spelled: `[${INVISIBLE.test(info.char) ? codePoints(info.char) : info.char}]`,
        accented: false,
      };
  }
}

/** Spells text with the NATO alphabet, one entry per visible character. */
export function spellText(text: string, options: SpellOptions): SpelledCharacter[] {
  return describeText(text).map((info) => spellCharacter(info, options));
}

export type Separator = 'line' | 'space' | 'dash';

const JOINERS: Readonly<Record<Separator, string>> = { line: '\n', space: ' ', dash: ' - ' };

/** Writes spelled characters one per line, or on one line separated by spaces or dashes. */
export function joinSpelled(spelled: readonly SpelledCharacter[], separator: Separator): string {
  return spelled.map((item) => item.spelled).join(JOINERS[separator]);
}

// Reading NATO words back.

const LETTERS_BY_WORD: ReadonlyMap<string, string> = new Map([
  ...Object.entries(LETTER_WORDS).map(([letter, word]) => [word.toLowerCase(), letter] as const),
  ['alpha', 'a'],
  ['juliet', 'j'],
  ['xray', 'x'],
  ['whisky', 'w'],
]);

const DIGITS_BY_WORD: ReadonlyMap<string, string> = new Map([
  ...DIGIT_WORDS.map((word, digit) => [word.toLowerCase(), String(digit)] as const),
  ['tree', '3'],
  ['fower', '4'],
  ['fife', '5'],
  ['niner', '9'],
]);

/** Spoken names of the period besides the one `symbolForName` knows. */
const EXTRA_SYMBOLS: ReadonlyMap<string, string> = new Map([
  ['stop', '.'],
  ['full stop', '.'],
  ['dot', '.'],
  ['decimal', '.'],
  ['point', '.'],
  ['hyphen', '-'],
]);

const UPPER_WORDS = new Set(['uppercase', 'upper', 'capital']);
const LOWER_WORDS = new Set(['lowercase', 'lower', 'small']);

function symbolFor(name: string): string | undefined {
  return symbolForName(name) ?? EXTRA_SYMBOLS.get(name.trim().replace(/\s+/g, ' ').toLowerCase());
}

/** A word in parentheses, a character in brackets, or a run of anything else between spaces. */
const TOKEN = /\(([^()]*)\)|\[([^\]]*)\]|[^\s()[\]]+/gu;

/** Code points as this tool writes invisible characters: `U+200B` or `U+000D U+0085`. */
const CODE_POINTS = /^U\+[0-9A-F]{4,6}(?: U\+[0-9A-F]{4,6})*$/iu;

/** Separators between bare words, as in `Hotel-India` or `Hotel, India`. */
const WORD_SEPARATORS = /[-\u2010-\u2015,;/|.]+/u;

/** Bare words of a token as typed, with `X-ray` kept as one word. */
function bareWords(token: string): string[] {
  if (LETTERS_BY_WORD.has(token.toLowerCase())) return [token];
  return token.split(WORD_SEPARATORS).filter((word) => word !== '');
}

export type ReadResult = {
  text: string;
  /** Words that are not NATO words, digits or symbol names, in the order found. They are left out of `text`. */
  unknown: string[];
};

/**
 * Reads NATO words back into text. Letter words give capitals unless `Lowercase` comes before them. It accepts the
 * words this tool writes, the common spellings Alpha, Juliet and Xray, digits as words (also Tree, Fower, Fife and
 * Niner), symbol names with or without parentheses (`(space)`, `period`, `stop`), and characters in brackets, as the
 * tool writes characters it cannot spell (`[ß]`, `[U+200B]`).
 */
export function readNato(input: string): ReadResult {
  const parts: string[] = [];
  const unknown: string[] = [];
  let pendingCase: 'upper' | 'lower' | null = null;
  // The index in `parts` of the last letter read from a letter word, so that `Echo (é)` gives `é`.
  let lastLetter = -1;

  const words: { word: string; kind: 'bare' | 'paren' | 'bracket'; raw: string }[] = [];
  for (const match of input.matchAll(TOKEN)) {
    if (match[1] !== undefined) words.push({ word: match[1], kind: 'paren', raw: match[0] });
    else if (match[2] !== undefined) words.push({ word: match[2], kind: 'bracket', raw: match[0] });
    else for (const raw of bareWords(match[0])) words.push({ word: raw.toLowerCase(), kind: 'bare', raw });
  }
  // `X ray`, and the `X` and `ray` of `Hotel-X-ray`.
  for (let index = 0; index + 1 < words.length; index++) {
    if (words[index].kind === 'bare' && words[index].word === 'x' && words[index + 1].kind === 'bare' && words[index + 1].word === 'ray') {
      words.splice(index, 2, { word: 'xray', kind: 'bare', raw: `${words[index].raw} ${words[index + 1].raw}` });
    }
  }

  for (const { word, kind, raw } of words) {
    if (kind === 'bracket') {
      const codes = CODE_POINTS.test(word)
        ? Array.from(word.matchAll(/U\+([0-9A-F]+)/giu), (code) => Number.parseInt(code[1], 16))
        : null;
      if (codes && codes.every((code) => code <= 0x10ffff)) parts.push(String.fromCodePoint(...codes));
      else parts.push(word);
      lastLetter = -1;
      continue;
    }
    if (kind === 'paren') {
      const symbol = symbolFor(word);
      if (symbol !== undefined) {
        parts.push(symbol);
        lastLetter = -1;
        continue;
      }
      // An accented letter after the word of its base letter, as in `Echo (é)`.
      const info = graphemes(word).length === 1 ? describeCharacter(word) : null;
      if (info?.kind === 'letter' && lastLetter === parts.length - 1 && parts[lastLetter].toLowerCase() === info.base) {
        parts[lastLetter] = word;
        lastLetter = -1;
        continue;
      }
      unknown.push(raw);
      continue;
    }

    if (UPPER_WORDS.has(word)) {
      pendingCase = 'upper';
      continue;
    }
    if (LOWER_WORDS.has(word)) {
      pendingCase = 'lower';
      continue;
    }
    const letter = LETTERS_BY_WORD.get(word);
    if (letter !== undefined) {
      parts.push(pendingCase === 'lower' ? letter : letter.toUpperCase());
      lastLetter = parts.length - 1;
      pendingCase = null;
      continue;
    }
    pendingCase = null;
    lastLetter = -1;
    const digit = DIGITS_BY_WORD.get(word);
    if (digit !== undefined) {
      parts.push(digit);
      continue;
    }
    const symbol = symbolFor(word);
    if (symbol !== undefined) {
      parts.push(symbol);
      continue;
    }
    unknown.push(raw);
  }

  return { text: parts.join(''), unknown };
}
