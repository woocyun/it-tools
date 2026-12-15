import { binaryToText, textToBinary } from './binary';

describe('textToBinary', () => {
  it('writes ASCII as one byte a character', () => {
    expect(textToBinary('Hi', 'spaces')).toEqual({
      binary: '01001000 01101001',
      hex: '48 69',
      octal: '110 151',
      characters: 2,
      bytes: 2,
      multiByte: false,
    });
    expect(textToBinary('Hi', 'none')).toMatchObject({ binary: '0100100001101001', hex: '4869', octal: '110151' });
    expect(textToBinary('Hi', 'characters')).toMatchObject({ binary: '01001000\n01101001', hex: '48\n69' });
  });

  it('writes multi-byte characters as UTF-8', () => {
    expect(textToBinary('\u00e9', 'spaces')).toMatchObject({
      binary: '11000011 10101001',
      hex: 'c3 a9',
      octal: '303 251',
      characters: 1,
      bytes: 2,
      multiByte: true,
    });
    expect(textToBinary('a\u20acb', 'characters')).toMatchObject({
      binary: '01100001\n11100010 10000010 10101100\n01100010',
      hex: '61\ne2 82 ac\n62',
      characters: 3,
      bytes: 5,
    });
  });

  it('writes an emoji as four bytes', () => {
    expect(textToBinary('\u{1F600}', 'spaces')).toMatchObject({
      binary: '11110000 10011111 10011000 10000000',
      hex: 'f0 9f 98 80',
      characters: 1,
      bytes: 4,
    });
    // A thumbs up with a skin tone is two code points, so two lines.
    expect(textToBinary('\u{1F44D}\u{1F3FD}', 'characters').binary.split('\n')).toHaveLength(2);
  });

  it('writes a line break as its own byte', () => {
    expect(textToBinary('a\nb', 'characters').binary).toBe('01100001\n00001010\n01100010');
  });

  it('gives nothing for no text', () => {
    expect(textToBinary('', 'spaces')).toMatchObject({ binary: '', characters: 0, bytes: 0 });
  });
});

describe('binaryToText', () => {
  it('reads bits with any whitespace or none', () => {
    expect(binaryToText('01001000 01101001')).toEqual({ ok: true, text: 'Hi', bytes: 2 });
    expect(binaryToText('0100100001101001')).toEqual({ ok: true, text: 'Hi', bytes: 2 });
    expect(binaryToText('0100 1000\n0110 1001\n')).toEqual({ ok: true, text: 'Hi', bytes: 2 });
  });

  it('reads multi-byte characters', () => {
    expect(binaryToText('11000011 10101001')).toMatchObject({ text: '\u00e9' });
    expect(binaryToText('11110000 10011111 10011000 10000000')).toMatchObject({ text: '\u{1F600}', bytes: 4 });
  });

  it('round-trips in every layout', () => {
    const samples = ['Hello, world!', 'na\u00efve caf\u00e9', '\u65e5\u672c\u8a9e', '\u{1F600} \u{1F44D}\u{1F3FD}', 'a\r\nb\tc', '\u0000'];
    for (const text of samples) {
      for (const layout of ['spaces', 'none', 'characters'] as const) {
        expect(binaryToText(textToBinary(text, layout).binary)).toMatchObject({ ok: true, text });
      }
    }
  });

  it('names a character other than 0 or 1 and its position', () => {
    expect(binaryToText('0100 2000')).toEqual({ ok: false, error: '\u201c2\u201d at character 6 is not 0 or 1.' });
    expect(binaryToText('01000001\n0b1')).toEqual({
      ok: false,
      error: '\u201cb\u201d at line 2, column 2 is not 0 or 1.',
    });
    expect(binaryToText('0100\u200b0001')).toEqual({ ok: false, error: 'U+200B at character 5 is not 0 or 1.' });
  });

  it('refuses a bit count not divisible by eight', () => {
    expect(binaryToText('0100000')).toEqual({
      ok: false,
      error: '7 bits is not a whole number of bytes: the last byte has 7 bits of 8.',
    });
    expect(binaryToText('01000001 1')).toEqual({
      ok: false,
      error: '9 bits is not a whole number of bytes: the last byte has 1 bit of 8.',
    });
  });

  it('says at which byte the bits are not UTF-8', () => {
    const cases: [string, string][] = [
      ['01000001 10101001', 'byte 2 (10101001) is a continuation byte (10xxxxxx) with no lead byte before it.'],
      ['11111111', 'byte 1 (11111111) never appears in UTF-8.'],
      [
        '11000011 01000001',
        'byte 1 (11000011) starts a 2-byte character, but byte 2 (01000001) is not a continuation byte (10xxxxxx).',
      ],
      ['01000001 11100010 10000010', 'byte 2 (11100010) starts a 3-byte character, but the bytes end first.'],
      ['11100000 10000000 10000000', 'the character starting at byte 1 uses more bytes than it needs (an overlong encoding).'],
      [
        '11101101 10100000 10000000',
        'the character starting at byte 1 encodes a surrogate (U+D800 to U+DFFF), which UTF-8 does not allow.',
      ],
      ['11110100 10010000 10000000 10000000', 'the character starting at byte 1 is past U+10FFFF, the last code point.'],
    ];
    for (const [bits, message] of cases) {
      expect(binaryToText(bits)).toEqual({ ok: false, error: `Not valid UTF-8: ${message}` });
    }
  });
});
