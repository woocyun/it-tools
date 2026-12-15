import { matchesAllWords, queryWords } from '@/search/words';
import { graphemes } from '@/text/graphemes';
import { escapeText, type EscapeStyle } from '@/text/unicode-escapes';

/** The five skin tones (Fitzpatrick types 1-2 to 6), lightest first. */
export const SKIN_TONES = [
  { code: 0x1f3fb, name: 'light skin tone' },
  { code: 0x1f3fc, name: 'medium-light skin tone' },
  { code: 0x1f3fd, name: 'medium skin tone' },
  { code: 0x1f3fe, name: 'medium-dark skin tone' },
  { code: 0x1f3ff, name: 'dark skin tone' },
] as const;

/** An index into SKIN_TONES. */
export type SkinTone = 0 | 1 | 2 | 3 | 4;

export const SKIN_TONE_INDEXES: readonly SkinTone[] = [0, 1, 2, 3, 4];

const VS16 = 0xfe0f;

/** Where the skin tones go in an emoji that takes them. */
export type ToneRule = {
  /** Indexes of the code points a tone follows; the same tone goes after each. */
  positions: readonly number[];
  /** For emoji of two people that may have different tones: the sequence for that, and where its two tones go. */
  mixed?: { codes: readonly number[]; positions: readonly [number, number] };
};

export type Emoji = {
  /** The emoji as text, fully qualified, without a skin tone. */
  text: string;
  codes: readonly number[];
  /** The CLDR short name, such as "grinning face". */
  name: string;
  keywords: readonly string[];
  /** The Emoji version it was added in, such as "1.0" or "15.1". */
  version: string;
  group: string;
  subgroup: string;
  tones: ToneRule | null;
  /** Name and keywords in lowercase, for searching. */
  search: string;
};

export type EmojiGroup = {
  name: string;
  emoji: readonly Emoji[];
  /** How many fully-qualified emoji emoji-test.txt has in the group, skin-tone variants included and not. */
  sourceTotal: number;
  sourceBases: number;
};

export type EmojiTable = {
  groups: readonly EmojiGroup[];
  all: readonly Emoji[];
  emojiVersion: string;
  cldrVersion: string;
  date: string;
  fullyQualifiedCount: number;
};

/** The generated module's exports. */
export type EmojiData = {
  GROUPS: readonly { name: string; sourceTotal: number; sourceBases: number; subgroups: readonly (readonly string[])[] }[];
  EMOJI_VERSION: string;
  CLDR_VERSION: string;
  EMOJI_DATA_DATE: string;
  FULLY_QUALIFIED_COUNT: number;
};

const readCodes = (text: string) => text.split('.').map((code) => parseInt(code, 16));
const readPositions = (text: string) => text.split(',').map(Number);

function readTones(text: string, codes: readonly number[]): ToneRule | null {
  if (text === '-') return null;
  const [uniform, mixed] = text.split('/');
  const rule: ToneRule = { positions: readPositions(uniform) };
  if (mixed !== undefined) {
    const [template, positions] = mixed.split('@');
    const [first, second] = readPositions(positions);
    rule.mixed = { codes: template === '' ? codes : readCodes(template), positions: [first, second] };
  }
  return rule;
}

/** Reads one line of the generated table: `code.points version tones name|keywords`. */
export function readEmojiLine(line: string, group: string, subgroup: string): Emoji {
  const bar = line.indexOf('|');
  const head = line.slice(0, bar);
  const [codesText, version, tones] = head.split(' ', 3);
  const name = head.slice(codesText.length + version.length + tones.length + 3);
  const keywords = line.slice(bar + 1).split(' ').filter(Boolean);
  const codes = readCodes(codesText);
  return {
    text: String.fromCodePoint(...codes),
    codes,
    name,
    keywords,
    version: version.includes('.') ? version : `${version}.0`,
    group,
    subgroup,
    tones: readTones(tones, codes),
    search: `${name} ${keywords.join(' ')}`.toLowerCase(),
  };
}

/** Builds the table from the generated data. */
export function buildEmojiTable(data: EmojiData): EmojiTable {
  const groups = data.GROUPS.map((group) => {
    const emoji: Emoji[] = [];
    for (const [subgroup, ...lines] of group.subgroups) {
      for (const line of lines) emoji.push(readEmojiLine(line, group.name, subgroup));
    }
    return { name: group.name, emoji, sourceTotal: group.sourceTotal, sourceBases: group.sourceBases };
  });
  return {
    groups,
    all: groups.flatMap((group) => group.emoji),
    emojiVersion: data.EMOJI_VERSION,
    cldrVersion: data.CLDR_VERSION,
    date: data.EMOJI_DATA_DATE,
    fullyQualifiedCount: data.FULLY_QUALIFIED_COUNT,
  };
}

let cached: EmojiTable | null = null;

/**
 * The table, read from the generated module the first time it is needed. A `require` here (instead of an import at
 * the top) keeps the module from running until then.
 */
export function emojiTable(): EmojiTable {
  if (!cached) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const data: EmojiData = require('./emoji-table');
    cached = buildEmojiTable(data);
  }
  return cached;
}

/** Inserts a tone after each position, dropping a VS16 that followed the code point there. */
function insertTones(codes: readonly number[], positions: readonly number[], tones: readonly number[]): number[] {
  const result: number[] = [];
  for (let index = 0; index < codes.length; index++) {
    const at = positions.indexOf(index);
    if (at < 0) {
      result.push(codes[index]);
      continue;
    }
    result.push(codes[index], tones[at]);
    if (codes[index + 1] === VS16) index++;
  }
  return result;
}

/** One emoji as it can be copied: the base emoji, or one with skin tones. */
export type EmojiVariant = {
  text: string;
  /** "thumbs up", "thumbs up: medium skin tone", "handshake: light skin tone, dark skin tone". */
  name: string;
  /** The tone of each person, or none for the base emoji. */
  tones: readonly SkinTone[];
};

export function baseVariant(emoji: Emoji): EmojiVariant {
  return { text: emoji.text, name: emoji.name, tones: [] };
}

/**
 * The emoji with a skin tone, or with two different tones for emoji of two people that take them (one per person,
 * in the order they are named). The base emoji when it takes no tone or `tones` is empty.
 */
export function withTones(emoji: Emoji, tones: readonly SkinTone[]): EmojiVariant {
  const rule = emoji.tones;
  if (!rule || tones.length === 0) return baseVariant(emoji);
  const [first, second = first] = tones;
  if (first === second || !rule.mixed) {
    const codes = insertTones(emoji.codes, rule.positions, rule.positions.map(() => SKIN_TONES[first].code));
    return { text: String.fromCodePoint(...codes), name: `${emoji.name}: ${SKIN_TONES[first].name}`, tones: [first] };
  }
  const codes = insertTones(rule.mixed.codes, rule.mixed.positions, [SKIN_TONES[first].code, SKIN_TONES[second].code]);
  return {
    text: String.fromCodePoint(...codes),
    name: `${emoji.name}: ${SKIN_TONES[first].name}, ${SKIN_TONES[second].name}`,
    tones: [first, second],
  };
}

/** The emoji with one skin tone when it takes skin tones and a tone is chosen, else the base emoji. */
export function withTone(emoji: Emoji, tone: SkinTone | null): EmojiVariant {
  return tone === null ? baseVariant(emoji) : withTones(emoji, [tone]);
}

/** Every skin-tone variant: five with one tone, then, for two people, the twenty with two different tones. */
export function toneVariants(emoji: Emoji): EmojiVariant[] {
  if (!emoji.tones) return [];
  const variants = SKIN_TONE_INDEXES.map((tone) => withTones(emoji, [tone]));
  if (emoji.tones.mixed) {
    for (const first of SKIN_TONE_INDEXES) {
      for (const second of SKIN_TONE_INDEXES) if (first !== second) variants.push(withTones(emoji, [first, second]));
    }
  }
  return variants;
}

const TONE_OR_VS16 = /[\u{1F3FB}-\u{1F3FF}\uFE0F]/gu;

/** The text without skin tones and VS16, so that an emoji typed or pasted in any form finds its base. */
function plain(text: string): string {
  return text.replace(TONE_OR_VS16, '');
}

/** A character found only in emoji: a pictograph, a flag's regional indicator or a keycap. */
const EMOJI_CHARACTER = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

const CODE_POINT = /^u\+([0-9a-f]{4,6})$/i;

/**
 * Whether an emoji matches a search. The query can be words, each of which must appear in the name or keywords;
 * a code point such as U+1F600, found in any emoji that contains it; or emoji themselves (typed or pasted, with or
 * without skin tones), each found as its base.
 */
export function emojiMatcher(query: string): ((emoji: Emoji) => boolean) | null {
  const trimmed = query.trim();
  if (trimmed === '') return null;
  const codePoint = trimmed.match(CODE_POINT);
  if (codePoint) {
    const code = parseInt(codePoint[1], 16);
    return (emoji) => emoji.codes.includes(code) || (emoji.tones !== null && SKIN_TONES.some((tone) => tone.code === code));
  }
  if (EMOJI_CHARACTER.test(trimmed)) {
    const wanted = new Set(graphemes(trimmed).map(plain).filter((text) => text.trim() !== ''));
    return (emoji) => wanted.has(plain(emoji.text));
  }
  const words = queryWords(trimmed);
  return (emoji) => matchesAllWords(emoji.search, words);
}

/** The groups with only the emoji that match the query, leaving out groups with none. Every emoji for no query. */
export function searchEmoji(table: EmojiTable, query: string): EmojiGroup[] {
  const matches = emojiMatcher(query);
  if (!matches) return [...table.groups];
  return table.groups
    .map((group) => ({ ...group, emoji: group.emoji.filter(matches) }))
    .filter((group) => group.emoji.length > 0);
}

/** The escapes offered for an emoji, in the order shown. */
export const EMOJI_ESCAPES: readonly { style: EscapeStyle; label: string }[] = [
  { style: 'js', label: 'JavaScript, JSON' },
  { style: 'js-braces', label: 'JavaScript (ES2015)' },
  { style: 'html-hex', label: 'HTML (hex)' },
  { style: 'html-decimal', label: 'HTML (decimal)' },
  { style: 'css', label: 'CSS' },
  { style: 'python', label: 'Python, C' },
  { style: 'percent', label: 'URL (UTF-8)' },
];

/** The emoji written in each escape style. */
export function emojiEscapes(text: string): { style: EscapeStyle; label: string; value: string }[] {
  return EMOJI_ESCAPES.map(({ style, label }) => ({ style, label, value: escapeText(text, style).trimEnd() }));
}

/** The emoji's code points, such as "U+1F44D U+1F3FD". */
export function codePointsText(text: string): string {
  return escapeText(text, 'code-points');
}

/** Splits emoji into rows of `columns`, for a grid drawn one row at a time. */
export function gridRows<T>(items: readonly T[], columns: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += columns) rows.push(items.slice(index, index + columns));
  return rows;
}

/** Adds a copied emoji to the front of the recent list, once, keeping at most `limit`. */
export function addRecent<T extends { text: string }>(recent: readonly T[], item: T, limit = 12): T[] {
  return [item, ...recent.filter((other) => other.text !== item.text)].slice(0, limit);
}
