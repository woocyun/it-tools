import { ESCAPE_STYLES, escapeText } from '@/text/unicode-escapes';

import { describeCharacters, describeCodePoint, STYLE_OPTIONS, unicodeToText } from './unicode';

const cp = (...codes: number[]) => String.fromCodePoint(...codes);
const B = '\\';
const OPEN = cp(0x201c);
const CLOSE = cp(0x201d);

describe('STYLE_OPTIONS', () => {
  it('lists every style once', () => {
    expect(STYLE_OPTIONS.map((option) => option.value).sort()).toEqual([...ESCAPE_STYLES].sort());
  });
});

describe('describeCodePoint', () => {
  it('gives every form of an ASCII letter', () => {
    expect(describeCodePoint(0x41)).toEqual({
      codePoint: 'U+0041',
      decimal: 65,
      utf16: '0041',
      utf8: '41',
      category: 'Lu',
      categoryName: 'Uppercase letter',
      script: 'Latin',
    });
  });

  it('gives surrogate pairs and four UTF-8 bytes for astral characters', () => {
    expect(describeCodePoint(0x1f600)).toMatchObject({
      codePoint: 'U+1F600',
      decimal: 128512,
      utf16: 'D83D DE00',
      utf8: 'F0 9F 98 80',
      category: 'So',
      script: 'Common',
    });
  });

  it('shows the replacement bytes for a lone surrogate', () => {
    expect(describeCodePoint(0xd800)).toMatchObject({ utf16: 'D800', utf8: 'EF BF BD', category: 'Cs' });
  });
});

describe('describeCharacters', () => {
  it('groups an emoji and its skin tone', () => {
    const { characters, total } = describeCharacters(cp(0x1f44b, 0x1f3fd, 0x41), 100);
    expect(total).toBe(2);
    expect(characters[0].display).toBe(cp(0x1f44b, 0x1f3fd));
    expect(characters[0].codePoints.map((info) => info.codePoint)).toEqual(['U+1F44B', 'U+1F3FD']);
    expect(characters[0].codePoints[1].categoryName).toBe('Modifier symbol');
  });

  it('groups a ZWJ sequence', () => {
    const { characters } = describeCharacters(cp(0x1f469, 0x200d, 0x1f4bb), 100);
    expect(characters).toHaveLength(1);
    expect(characters[0].codePoints.map((info) => info.category)).toEqual(['So', 'Cf', 'So']);
  });

  it('groups a letter with combining marks', () => {
    const { characters } = describeCharacters(cp(0x65, 0x301, 0x323), 100);
    expect(characters).toHaveLength(1);
    expect(characters[0].codePoints.map((info) => [info.codePoint, info.script])).toEqual([
      ['U+0065', 'Latin'],
      ['U+0301', 'Inherited'],
      ['U+0323', 'Inherited'],
    ]);
  });

  it('shows invisible characters by their code point', () => {
    const { characters } = describeCharacters(' \n\u200B', 100);
    expect(characters.map((info) => [info.display, info.visible])).toEqual([
      ['U+0020', false],
      ['U+000A', false],
      ['U+200B', false],
    ]);
  });

  it('stops at the limit but counts everything', () => {
    const { characters, total } = describeCharacters('abcdef', 4);
    expect(characters).toHaveLength(4);
    expect(total).toBe(6);
  });
});

describe('unicodeToText', () => {
  it.each(ESCAPE_STYLES)('reads back text written in the %s style', (style) => {
    const text = `Hi ${cp(0xe9)} ${cp(0x1f44b, 0x1f3fd)} ${cp(0x1f469, 0x200d, 0x1f4bb)} ${cp(0x65, 0x301)} ${cp(0x10348)}`;
    expect(unicodeToText(escapeText(text, style))).toMatchObject({ ok: true, text });
    expect(unicodeToText(escapeText(text, style, true))).toMatchObject({ ok: true, text });
  });

  const error = (input: string) => {
    const result = unicodeToText(input);
    if (result.ok) throw new Error(`expected an error for ${input}`);
    return result.error;
  };

  it('says which escape is short of digits, and where', () => {
    expect(error(`ab ${B}u12`)).toBe(`${OPEN}${B}u12${CLOSE} at character 4 needs 4 hex digits.`);
    expect(error('U+0041\nU+')).toBe(`${OPEN}U+${CLOSE} at line 2, column 1 needs 4 to 6 hex digits.`);
    expect(error('&#x;')).toBe(`${OPEN}&#x${CLOSE} at character 1 needs hex digits.`);
  });

  it('counts the position in characters, not code units', () => {
    expect(error(`${cp(0x1f600)}%4`)).toBe(`${OPEN}%4${CLOSE} at character 2 needs 2 hex digits.`);
  });

  it('says which escape is not closed', () => {
    expect(error(`${B}u{41`)).toBe(`${OPEN}${B}u{41${CLOSE} at character 1 needs a closing }.`);
    expect(error('&#65 x')).toBe(`${OPEN}&#65${CLOSE} at character 1 needs a closing ;.`);
  });

  it('names unknown escapes and a trailing backslash', () => {
    expect(error(`a${B}q`)).toBe(`${OPEN}${B}q${CLOSE} at character 2 is not an escape this tool reads.`);
    expect(error(`a${B}`)).toBe('The backslash at character 2 has nothing after it.');
  });

  it('explains lone surrogates', () => {
    expect(error(`${B}uD83D x`)).toBe(
      `${OPEN}${B}uD83D${CLOSE} at character 1 is a lone surrogate (U+D83D): a high surrogate needs a low one ` +
        '(DC00 to DFFF) right after it.',
    );
    expect(error('U+0041 U+DE00')).toBe(
      `${OPEN}U+DE00${CLOSE} at character 8 is a lone surrogate (U+DE00): a low surrogate must follow a high one ` +
        '(D800 to DBFF).',
    );
  });

  it('rejects values past U+10FFFF', () => {
    expect(error('U+110000')).toBe(`${OPEN}U+110000${CLOSE} at character 1 is past U+10FFFF, the last code point.`);
    expect(error(`${B}u{110000}`)).toBe(
      `${OPEN}${B}u{110000}${CLOSE} at character 1 is past U+10FFFF, the last code point.`,
    );
  });

  it('explains percent-encoded bytes that are not UTF-8', () => {
    expect(error('x%C3')).toBe(
      `${OPEN}%C3${CLOSE} at character 2 is not valid UTF-8: it starts a multi-byte character, but the bytes end first.`,
    );
    expect(error('%FF')).toBe(`${OPEN}%FF${CLOSE} at character 1 is not valid UTF-8: it has a byte that never appears in UTF-8.`);
  });
});
