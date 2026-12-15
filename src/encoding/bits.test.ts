import { bitsToBytes, bytesToBits, bytesToOctal, byteToBits } from './bits';

describe('byteToBits', () => {
  it('pads to eight bits', () => {
    expect(byteToBits(0)).toBe('00000000');
    expect(byteToBits(0x41)).toBe('01000001');
    expect(byteToBits(0xff)).toBe('11111111');
  });
});

describe('bytesToBits', () => {
  it('joins bytes with a space or the given separator', () => {
    const bytes = Uint8Array.from([0x48, 0x69]);
    expect(bytesToBits(bytes)).toBe('01001000 01101001');
    expect(bytesToBits(bytes, '')).toBe('0100100001101001');
    expect(bytesToBits(new Uint8Array())).toBe('');
  });
});

describe('bytesToOctal', () => {
  it('writes three octal digits a byte', () => {
    expect(bytesToOctal(Uint8Array.from([0, 8, 0x41, 0xff]))).toBe('000 010 101 377');
  });
});

describe('bitsToBytes', () => {
  const read = (text: string) => {
    const result = bitsToBytes(text);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return Array.from(result.bytes);
  };

  it('reads bits with any whitespace or none', () => {
    expect(read('01001000 01101001')).toEqual([0x48, 0x69]);
    expect(read('0100100001101001')).toEqual([0x48, 0x69]);
    expect(read(' 0100 1000\n\t0110\r\n1001 ')).toEqual([0x48, 0x69]);
    expect(read('')).toEqual([]);
    expect(read('  \n ')).toEqual([]);
  });

  it('round-trips every byte', () => {
    const all = Uint8Array.from({ length: 256 }, (_, index) => index);
    expect(read(bytesToBits(all))).toEqual(Array.from(all));
    expect(read(bytesToBits(all, ''))).toEqual(Array.from(all));
  });

  it('gives the position of a character other than 0 or 1', () => {
    expect(bitsToBytes('0100 2000')).toEqual({
      ok: false,
      error: { kind: 'character', character: '2', position: 6, line: 1, column: 6 },
    });
    expect(bitsToBytes('01000001\n0b1')).toEqual({
      ok: false,
      error: { kind: 'character', character: 'b', position: 11, line: 2, column: 2 },
    });
  });

  it('counts an emoji as one character', () => {
    expect(bitsToBytes('\u{1F600}x')).toEqual({
      ok: false,
      error: { kind: 'character', character: '\u{1F600}', position: 1, line: 1, column: 1 },
    });
    expect(bitsToBytes('0\u{1F600}')).toMatchObject({ error: { position: 2 } });
  });

  it('refuses a bit count not divisible by eight', () => {
    expect(bitsToBytes('0100000')).toEqual({ ok: false, error: { kind: 'length', bits: 7 } });
    expect(bitsToBytes('01000001 1')).toEqual({ ok: false, error: { kind: 'length', bits: 9 } });
  });
});
