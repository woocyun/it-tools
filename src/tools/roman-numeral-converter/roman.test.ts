import { convert, MAX_VALUE, MIN_VALUE, romanParts, toRoman } from './roman';

function errorOf(input: string): string | null {
  const result = convert(input);
  return result.ok ? null : result.error;
}

describe('toRoman', () => {
  it('writes each symbol', () => {
    expect(toRoman(1)).toBe('I');
    expect(toRoman(5)).toBe('V');
    expect(toRoman(10)).toBe('X');
    expect(toRoman(50)).toBe('L');
    expect(toRoman(100)).toBe('C');
    expect(toRoman(500)).toBe('D');
    expect(toRoman(1000)).toBe('M');
  });

  it('subtracts for fours and nines', () => {
    expect(toRoman(4)).toBe('IV');
    expect(toRoman(9)).toBe('IX');
    expect(toRoman(40)).toBe('XL');
    expect(toRoman(90)).toBe('XC');
    expect(toRoman(400)).toBe('CD');
    expect(toRoman(900)).toBe('CM');
  });

  it('writes whole numbers', () => {
    expect(toRoman(3)).toBe('III');
    expect(toRoman(14)).toBe('XIV');
    expect(toRoman(49)).toBe('XLIX');
    expect(toRoman(444)).toBe('CDXLIV');
    expect(toRoman(1994)).toBe('MCMXCIV');
    expect(toRoman(2026)).toBe('MMXXVI');
    expect(toRoman(3888)).toBe('MMMDCCCLXXXVIII');
    expect(toRoman(3999)).toBe('MMMCMXCIX');
  });

  it('rejects numbers it cannot write', () => {
    for (const value of [0, -1, 4000, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => toRoman(value)).toThrow(RangeError);
    }
  });
});

describe('romanParts', () => {
  it('splits a numeral by decimal place', () => {
    expect(romanParts(1994)).toEqual([
      { roman: 'M', value: 1000 },
      { roman: 'CM', value: 900 },
      { roman: 'XC', value: 90 },
      { roman: 'IV', value: 4 },
    ]);
  });

  it('leaves out places that are zero', () => {
    expect(romanParts(2008)).toEqual([
      { roman: 'MM', value: 2000 },
      { roman: 'VIII', value: 8 },
    ]);
    expect(romanParts(7)).toEqual([{ roman: 'VII', value: 7 }]);
  });

  it('adds up to the number, and joins up to the numeral', () => {
    for (let value = MIN_VALUE; value <= MAX_VALUE; value++) {
      const parts = romanParts(value);
      expect(parts.reduce((sum, part) => sum + part.value, 0)).toBe(value);
      expect(parts.map((part) => part.roman).join('')).toBe(toRoman(value));
    }
  });
});

describe('convert', () => {
  it('turns a number into a numeral', () => {
    expect(convert('1994')).toEqual({ ok: true, from: 'number', value: 1994, roman: 'MCMXCIV' });
    expect(convert('1')).toEqual({ ok: true, from: 'number', value: 1, roman: 'I' });
    expect(convert('3999')).toEqual({ ok: true, from: 'number', value: 3999, roman: 'MMMCMXCIX' });
  });

  it('turns a numeral into a number', () => {
    expect(convert('MCMXCIV')).toEqual({
      ok: true,
      from: 'roman',
      value: 1994,
      roman: 'MCMXCIV',
      written: 'MCMXCIV',
    });
  });

  it('round-trips every number', () => {
    for (let value = MIN_VALUE; value <= MAX_VALUE; value++) {
      expect(convert(toRoman(value))).toMatchObject({ ok: true, from: 'roman', value });
    }
  });

  it('reads numerals in either case', () => {
    expect(convert('mcmxciv')).toMatchObject({ ok: true, value: 1994, written: 'MCMXCIV' });
    expect(convert('McMxCiV')).toMatchObject({ ok: true, value: 1994, written: 'MCMXCIV' });
  });

  it('ignores spaces, line breaks and leading zeros', () => {
    expect(convert(' 1 994\n')).toMatchObject({ ok: true, from: 'number', value: 1994 });
    expect(convert('  MM XXVI ')).toMatchObject({ ok: true, from: 'roman', value: 2026 });
    expect(convert('0042')).toMatchObject({ ok: true, from: 'number', value: 42, roman: 'XLII' });
  });

  it('reads the additive form and gives the standard one', () => {
    expect(convert('IIII')).toMatchObject({ ok: true, value: 4, roman: 'IV', written: 'IIII' });
    expect(convert('VIIII')).toMatchObject({ ok: true, value: 9, roman: 'IX' });
    expect(convert('XXXX')).toMatchObject({ ok: true, value: 40, roman: 'XL' });
    expect(convert('LXXXX')).toMatchObject({ ok: true, value: 90, roman: 'XC' });
    expect(convert('CCCC')).toMatchObject({ ok: true, value: 400, roman: 'CD' });
    expect(convert('DCCCC')).toMatchObject({ ok: true, value: 900, roman: 'CM' });
    expect(convert('MDCCCCX')).toMatchObject({ ok: true, value: 1910, roman: 'MCMX' });
    expect(convert('MMMDCCCCLXXXXVIIII')).toMatchObject({ ok: true, value: 3999, roman: 'MMMCMXCIX' });
  });

  it('rejects numerals that break the rules', () => {
    const malformed = ['IIIII', 'VV', 'LL', 'DD', 'IL', 'IC', 'IM', 'XM', 'VX', 'IIX', 'IXI', 'IVI', 'XCX', 'CMC', 'IXIV'];
    for (const numeral of malformed) {
      expect(errorOf(numeral)).toBe(
        `${numeral} is not a Roman numeral. Symbols run from largest to smallest, and a smaller one comes first only in IV, IX, XL, XC, CD and CM.`,
      );
    }
  });

  it('names a character that is not a symbol', () => {
    expect(errorOf('XIA')).toBe('"A" is not a Roman numeral symbol. The symbols are I, V, X, L, C, D and M.');
    expect(errorOf('x😀')).toBe('"😀" is not a Roman numeral symbol. The symbols are I, V, X, L, C, D and M.');
    // The dotless ı uppercases to I, but it is not an ASCII letter.
    expect(errorOf('xı')).toBe('"ı" is not a Roman numeral symbol. The symbols are I, V, X, L, C, D and M.');
  });

  it('rejects numbers and numerals past 3,999', () => {
    expect(errorOf('4000')).toBe('The largest number these symbols can write is 3,999 (MMMCMXCIX).');
    expect(errorOf('99999999999999999999999')).toBe('The largest number these symbols can write is 3,999 (MMMCMXCIX).');
    expect(errorOf('MMMM')).toBe('The largest numeral these symbols can write is 3,999 (MMMCMXCIX).');
    expect(errorOf('mmmmxii')).toBe('The largest numeral these symbols can write is 3,999 (MMMCMXCIX).');
  });

  it('rejects zero, negative numbers and anything that is not whole', () => {
    expect(errorOf('0')).toBe('Roman numerals have no zero.');
    expect(errorOf('000')).toBe('Roman numerals have no zero.');
    expect(errorOf('-5')).toBe('Roman numerals have no negative numbers.');
    const mixed = 'Enter a whole number using digits only, or a Roman numeral using letters only.';
    expect(errorOf('3.5')).toBe(mixed);
    expect(errorOf('1,994')).toBe(mixed);
    expect(errorOf('12X')).toBe(mixed);
    expect(errorOf('X2')).toBe(mixed);
  });

  it('asks for input when there is none', () => {
    expect(errorOf('')).toBe('Enter a number or a Roman numeral.');
    expect(errorOf('  \n')).toBe('Enter a number or a Roman numeral.');
  });
});
