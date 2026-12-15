import { graphemes } from '@/text/graphemes';

import {
  addRecent,
  buildEmojiTable,
  codePointsText,
  emojiEscapes,
  emojiTable,
  gridRows,
  readEmojiLine,
  searchEmoji,
  SKIN_TONE_INDEXES,
  toneVariants,
  withTone,
  withTones,
  type Emoji,
} from './emoji';

const table = emojiTable();
const cp = (...codes: number[]) => String.fromCodePoint(...codes);
const B = '\\';

/** The base emoji with this text. */
function find(text: string): Emoji {
  const emoji = table.all.find((entry) => entry.text === text);
  if (!emoji) throw new Error(`not in the table: ${codePointsText(text)}`);
  return emoji;
}

/** The texts of the emoji a search finds. */
const found = (query: string) => searchEmoji(table, query).flatMap((group) => group.emoji.map((emoji) => emoji.text));

const GRINNING = cp(0x1f600);
const THUMBS_UP = cp(0x1f44d);
const JOY = cp(0x1f602);
const RED_HEART = cp(0x2764, 0xfe0f);
const FRANCE = cp(0x1f1eb, 0x1f1f7);
const POINT_UP = cp(0x261d, 0xfe0f);
const MAN_GOLFING = cp(0x1f3cc, 0xfe0f, 0x200d, 0x2642, 0xfe0f);
const PEOPLE_HOLDING_HANDS = cp(0x1f9d1, 0x200d, 0x1f91d, 0x200d, 0x1f9d1);
const WOMAN_AND_MAN_HOLDING_HANDS = cp(0x1f46b);
const HANDSHAKE = cp(0x1f91d);
const KISS = cp(0x1f48f);

describe('the generated table', () => {
  it('records its sources', () => {
    expect(table.emojiVersion).toMatch(/^\d+\.\d$/);
    expect(table.cldrVersion).toMatch(/^\d+$/);
    expect(table.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('lists the groups of emoji-test.txt in CLDR order, without the Component group', () => {
    expect(table.groups.map((group) => group.name)).toEqual([
      'Smileys & Emotion',
      'People & Body',
      'Animals & Nature',
      'Food & Drink',
      'Travel & Places',
      'Activities',
      'Objects',
      'Symbols',
      'Flags',
    ]);
    expect(table.all[0].text).toBe(GRINNING);
  });

  it('is well formed', () => {
    const newest = Number(table.emojiVersion);
    for (const emoji of table.all) {
      expect(emoji.name).toMatch(/^\S.*\S$|^\S$/);
      expect(emoji.text).toBe(cp(...emoji.codes));
      expect(emoji.codes.every((code) => Number.isInteger(code) && code > 0 && code <= 0x10ffff)).toBe(true);
      expect(emoji.codes.some((code) => code >= 0x1f3fb && code <= 0x1f3ff)).toBe(false);
      expect(emoji.version).toMatch(/^\d+\.\d$/);
      expect(Number(emoji.version)).toBeLessThanOrEqual(newest);
      expect(emoji.subgroup).toMatch(/^[a-z0-9-]+( & [a-z]+)?$/);
      expect(emoji.keywords.every((word) => word === word.toLowerCase() && !word.includes(' '))).toBe(true);
      for (const position of emoji.tones?.positions ?? []) expect(position).toBeLessThan(emoji.codes.length);
    }
    expect(new Set(table.all.map((emoji) => emoji.text)).size).toBe(table.all.length);
  });

  it('has as many emoji per group as emoji-test.txt, once the skin-tone variants are composed', () => {
    let total = 0;
    for (const group of table.groups) {
      const variants = group.emoji.flatMap(toneVariants);
      expect(group.emoji.length).toBe(group.sourceBases);
      expect(group.emoji.length + variants.length).toBe(group.sourceTotal);
      total += group.sourceTotal;
    }
    expect(total).toBe(table.fullyQualifiedCount);
    expect(table.fullyQualifiedCount).toBeGreaterThan(3900);
  });

  it('composes every skin-tone variant only once, and none is a base emoji', () => {
    const texts = table.all.flatMap((emoji) => toneVariants(emoji).map((variant) => variant.text));
    const bases = new Set(table.all.map((emoji) => emoji.text));
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts.some((text) => bases.has(text))).toBe(false);
  });

  it('draws every emoji and variant as one character', () => {
    for (const emoji of table.all) {
      expect(graphemes(emoji.text)).toHaveLength(1);
      for (const variant of toneVariants(emoji)) expect(graphemes(variant.text)).toHaveLength(1);
    }
  });

  it('gives most emoji keywords that are not already in the name', () => {
    expect(find(GRINNING).keywords).toEqual(expect.arrayContaining(['happy', 'smile']));
    expect(find(GRINNING).keywords).not.toContain('grinning');
    expect(table.all.filter((emoji) => emoji.keywords.length > 0).length).toBeGreaterThan(table.all.length * 0.75);
  });
});

describe('readEmojiLine and buildEmojiTable', () => {
  it('read the generated format', () => {
    const emoji = readEmojiLine('1F91D 3 0/1FAF1.200D.1FAF2@0,2 handshake|agreement deal', 'People & Body', 'hands');
    expect(emoji).toMatchObject({
      text: HANDSHAKE,
      name: 'handshake',
      version: '3.0',
      keywords: ['agreement', 'deal'],
      tones: { positions: [0], mixed: { codes: [0x1faf1, 0x200d, 0x1faf2], positions: [0, 2] } },
      search: 'handshake agreement deal',
    });
    expect(readEmojiLine('1F3F3.FE0F.200D.1F308 4 - rainbow flag|', 'Flags', 'flag')).toMatchObject({
      text: cp(0x1f3f3, 0xfe0f, 0x200d, 0x1f308),
      name: 'rainbow flag',
      version: '4.0',
      keywords: [],
      tones: null,
    });
    expect(readEmojiLine('1F9D1.200D.1F91D.200D.1F9D1 12 0,4/@0,4 people holding hands|', 'People & Body', 'family').tones)
      .toEqual({ positions: [0, 4], mixed: { codes: [0x1f9d1, 0x200d, 0x1f91d, 0x200d, 0x1f9d1], positions: [0, 4] } });
  });

  it('keeps names with colons, commas and spaces', () => {
    const built = buildEmojiTable({
      GROUPS: [
        {
          name: 'Flags',
          sourceTotal: 1,
          sourceBases: 1,
          subgroups: [['country-flag', '1F1EB.1F1F7 2 - flag: France|']],
        },
      ],
      EMOJI_VERSION: '17.0',
      CLDR_VERSION: '49',
      EMOJI_DATA_DATE: '2026-12-15',
      FULLY_QUALIFIED_COUNT: 1,
    });
    expect(built.all[0]).toMatchObject({ text: FRANCE, name: 'flag: France', group: 'Flags', subgroup: 'country-flag' });
  });
});

describe('skin tones', () => {
  it('adds a tone after the emoji', () => {
    expect(withTone(find(THUMBS_UP), 2)).toEqual({ text: cp(0x1f44d, 0x1f3fd), name: 'thumbs up: medium skin tone', tones: [2] });
    expect(withTone(find(THUMBS_UP), null)).toEqual({ text: THUMBS_UP, name: 'thumbs up', tones: [] });
    expect(toneVariants(find(THUMBS_UP)).map((variant) => variant.text)).toEqual(
      [0x1f3fb, 0x1f3fc, 0x1f3fd, 0x1f3fe, 0x1f3ff].map((tone) => cp(0x1f44d, tone)),
    );
  });

  it('replaces the VS16 after the person with the tone', () => {
    expect(withTone(find(POINT_UP), 0).text).toBe(cp(0x261d, 0x1f3fb));
    expect(withTone(find(MAN_GOLFING), 4).text).toBe(cp(0x1f3cc, 0x1f3ff, 0x200d, 0x2642, 0xfe0f));
  });

  it('leaves emoji that take no tone as they are', () => {
    expect(find(GRINNING).tones).toBeNull();
    expect(withTone(find(GRINNING), 3)).toEqual({ text: GRINNING, name: 'grinning face', tones: [] });
    expect(toneVariants(find(GRINNING))).toEqual([]);
  });

  it('gives each person a tone in emoji of two people', () => {
    const people = find(PEOPLE_HOLDING_HANDS);
    expect(withTones(people, [1, 1]).text).toBe(cp(0x1f9d1, 0x1f3fc, 0x200d, 0x1f91d, 0x200d, 0x1f9d1, 0x1f3fc));
    expect(withTones(people, [0, 4])).toEqual({
      text: cp(0x1f9d1, 0x1f3fb, 0x200d, 0x1f91d, 0x200d, 0x1f9d1, 0x1f3ff),
      name: 'people holding hands: light skin tone, dark skin tone',
      tones: [0, 4],
    });
    expect(toneVariants(people)).toHaveLength(25);
  });

  it('uses the single character for one tone and the joined form for two', () => {
    const couple = find(WOMAN_AND_MAN_HOLDING_HANDS);
    expect(withTones(couple, [1]).text).toBe(cp(0x1f46b, 0x1f3fc));
    expect(withTones(couple, [1, 3]).text).toBe(cp(0x1f469, 0x1f3fc, 0x200d, 0x1f91d, 0x200d, 0x1f468, 0x1f3fe));
    expect(withTones(find(HANDSHAKE), [2, 2]).text).toBe(cp(0x1f91d, 0x1f3fd));
    expect(withTones(find(HANDSHAKE), [0, 4]).text).toBe(cp(0x1faf1, 0x1f3fb, 0x200d, 0x1faf2, 0x1f3ff));
    expect(withTones(find(KISS), [0, 1]).text).toBe(
      cp(0x1f9d1, 0x1f3fb, 0x200d, 0x2764, 0xfe0f, 0x200d, 0x1f48b, 0x200d, 0x1f9d1, 0x1f3fc),
    );
  });

  it('gives two tones only to emoji of two people', () => {
    expect(withTones(find(THUMBS_UP), [0, 4]).text).toBe(cp(0x1f44d, 0x1f3fb));
    const mixed = table.all.filter((emoji) => emoji.tones?.mixed);
    expect(mixed.length).toBeGreaterThan(10);
    for (const emoji of mixed) {
      for (const first of SKIN_TONE_INDEXES) expect(withTones(emoji, [first, first]).text).toBe(withTone(emoji, first).text);
    }
  });
});

describe('ZWJ sequences', () => {
  it('lists joined emoji as one emoji', () => {
    const rainbow = find(cp(0x1f3f3, 0xfe0f, 0x200d, 0x1f308));
    expect(rainbow).toMatchObject({ name: 'rainbow flag', group: 'Flags' });
    const technologist = find(cp(0x1f469, 0x200d, 0x1f4bb));
    expect(technologist.name).toBe('woman technologist');
    expect(withTone(technologist, 3).text).toBe(cp(0x1f469, 0x1f3fe, 0x200d, 0x1f4bb));
    expect(find(cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467, 0x200d, 0x1f466)).name).toBe('family: man, woman, girl, boy');
    expect(codePointsText(MAN_GOLFING)).toBe('U+1F3CC U+FE0F U+200D U+2642 U+FE0F');
  });
});

describe('searchEmoji', () => {
  it('finds emoji by name', () => {
    expect(found('grinning face')[0]).toBe(GRINNING);
    expect(found('thumbs up')).toContain(THUMBS_UP);
    expect(found('flag france')).toEqual([FRANCE]);
  });

  it('finds emoji by keyword', () => {
    expect(found('lol')).toContain(JOY);
    expect(found('love')).toContain(RED_HEART);
    expect(found('+1')).toContain(THUMBS_UP);
  });

  it('needs every word, in any order and case', () => {
    expect(found('HEART red')).toContain(RED_HEART);
    expect(found('red heart')).not.toContain(find(cp(0x1f49b)).text);
    expect(found('face grinning sweat')).toEqual([cp(0x1f605)]);
    expect(found('zzzqqq')).toEqual([]);
  });

  it('returns every emoji, in all groups, for an empty query', () => {
    expect(searchEmoji(table, '  ')).toHaveLength(9);
    expect(found('')).toHaveLength(table.all.length);
  });

  it('leaves out groups with no match', () => {
    expect(searchEmoji(table, 'france').map((group) => group.name)).toEqual(['Flags']);
  });

  it('finds an emoji typed or pasted, with or without skin tone or VS16', () => {
    expect(found(cp(0x1f44d, 0x1f3fd))).toEqual([THUMBS_UP]);
    expect(found(cp(0x2764))).toEqual([RED_HEART]);
    expect(found(`${GRINNING} ${FRANCE}`)).toEqual([GRINNING, FRANCE]);
    expect(found(cp(0x1f9d1, 0x1f3fb, 0x200d, 0x1f91d, 0x200d, 0x1f9d1, 0x1f3ff))).toEqual([PEOPLE_HOLDING_HANDS]);
  });

  it('finds emoji by a code point', () => {
    expect(found('U+1F600')).toEqual([GRINNING]);
    expect(found('u+1f308')).toContain(cp(0x1f3f3, 0xfe0f, 0x200d, 0x1f308));
    expect(found('U+1F3FD')).toContain(THUMBS_UP);
  });
});

describe('escapes', () => {
  it('writes the emoji in each escape style', () => {
    const escapes = Object.fromEntries(emojiEscapes(cp(0x1f44d, 0x1f3fd)).map((escape) => [escape.style, escape.value]));
    expect(escapes).toEqual({
      js: `${B}uD83D${B}uDC4D${B}uD83C${B}uDFFD`,
      'js-braces': `${B}u{1F44D}${B}u{1F3FD}`,
      'html-hex': '&#x1F44D;&#x1F3FD;',
      'html-decimal': '&#128077;&#127997;',
      css: `${B}1F44D ${B}1F3FD`,
      python: `${B}U0001F44D${B}U0001F3FD`,
      percent: '%F0%9F%91%8D%F0%9F%8F%BD',
    });
  });

  it('keeps the VS16 and joiners', () => {
    const escapes = Object.fromEntries(emojiEscapes(RED_HEART).map((escape) => [escape.style, escape.value]));
    expect(escapes.js).toBe(`${B}u2764${B}uFE0F`);
    expect(codePointsText(RED_HEART)).toBe('U+2764 U+FE0F');
  });
});

describe('gridRows and addRecent', () => {
  it('splits a list into rows', () => {
    expect(gridRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(gridRows([], 8)).toEqual([]);
  });

  it('puts the latest copy first, once, and keeps a few', () => {
    const a = { text: 'a' };
    const b = { text: 'b' };
    expect(addRecent([a, b], b)).toEqual([b, a]);
    expect(addRecent([a], b)).toEqual([b, a]);
    const many = Array.from({ length: 20 }, (_, index) => ({ text: String(index) }));
    expect(addRecent(many, a, 12)).toHaveLength(12);
  });
});
