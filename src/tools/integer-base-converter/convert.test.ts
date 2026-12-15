import { digitRange, formatInteger, MAX_BASE, MIN_BASE, parseInteger } from './convert';

function parsed(input: string, base: number): bigint {
  const result = parseInteger(input, base);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function errorOf(input: string, base: number): string | null {
  const result = parseInteger(input, base);
  return result.ok ? null : result.error;
}

describe('parseInteger', () => {
  it('reads a number in the given base', () => {
    expect(parsed('255', 10)).toBe(255n);
    expect(parsed('11111111', 2)).toBe(255n);
    expect(parsed('377', 8)).toBe(255n);
    expect(parsed('ff', 16)).toBe(255n);
    expect(parsed('73', 36)).toBe(255n);
  });

  it('reads zero, with or without leading zeros or a minus sign', () => {
    expect(parsed('0', 10)).toBe(0n);
    expect(parsed('000', 2)).toBe(0n);
    expect(parsed('-0', 16)).toBe(0n);
    expect(parsed('007', 10)).toBe(7n);
  });

  it('reads negative numbers', () => {
    expect(parsed('-255', 10)).toBe(-255n);
    expect(parsed('-ff', 16)).toBe(-255n);
    expect(parsed('-1000', 2)).toBe(-8n);
  });

  it('reads letters in either case', () => {
    expect(parsed('DeadBeef', 16)).toBe(0xdeadbeefn);
    expect(parsed('DEADBEEF', 16)).toBe(0xdeadbeefn);
    expect(parsed('Zz', 36)).toBe(1295n);
  });

  it('reads values beyond 64 bits exactly', () => {
    expect(parsed('18446744073709551616', 10)).toBe(2n ** 64n);
    expect(parsed('1' + '0'.repeat(64), 2)).toBe(2n ** 64n);
    expect(parsed('f'.repeat(64), 16)).toBe(2n ** 256n - 1n);
    // 2^53 + 1 is the first whole number a double cannot hold.
    expect(parsed('9007199254740993', 10)).toBe(9007199254740993n);
    expect(parsed('-340282366920938463463374607431768211457', 10)).toBe(-(2n ** 128n) - 1n);
  });

  it('ignores spaces, line breaks and underscores between digits', () => {
    expect(parsed('1 000 000', 10)).toBe(1000000n);
    expect(parsed('1_000_000', 10)).toBe(1000000n);
    expect(parsed('1111_0000 1010\n0101', 2)).toBe(0xf0a5n);
    expect(parsed('  ff\t', 16)).toBe(255n);
    expect(parsed('- 1_0', 10)).toBe(-10n);
    expect(parsed('0x_ff', 16)).toBe(255n);
  });

  it('accepts the prefix that names the base', () => {
    expect(parsed('0xff', 16)).toBe(255n);
    expect(parsed('0XFF', 16)).toBe(255n);
    expect(parsed('0o377', 8)).toBe(255n);
    expect(parsed('0O377', 8)).toBe(255n);
    expect(parsed('0b11111111', 2)).toBe(255n);
    expect(parsed('0B11111111', 2)).toBe(255n);
    expect(parsed('-0xff', 16)).toBe(-255n);
    expect(parsed('0x0', 16)).toBe(0n);
  });

  it('reads a prefix letter as a digit in a base that has it', () => {
    expect(parsed('0b1', 16)).toBe(0xb1n);
    expect(parsed('0b1', 12)).toBe(133n);
    expect(parsed('0o7', 36)).toBe(24n * 36n + 7n);
    expect(parsed('0x10', 36)).toBe(33n * 36n * 36n + 36n);
  });

  it('rejects a prefix that names another base', () => {
    expect(errorOf('0xff', 10)).toBe('"x" is not a digit in base 10, which uses 0 to 9.');
    expect(errorOf('0b101', 8)).toBe('"b" is not a digit in base 8, which uses 0 to 7.');
    expect(errorOf('0o17', 16)).toBe('"o" is not a digit in base 16, which uses 0 to 9 and a to f.');
    expect(errorOf('0x1', 2)).toBe('"x" is not a digit in base 2, which uses 0 and 1.');
  });

  it('accepts a prefix once, and only before the digits', () => {
    expect(errorOf('0x0xff', 16)).toBe('"x" is not a digit in base 16, which uses 0 to 9 and a to f.');
    expect(errorOf('ff0x', 16)).toBe('"x" is not a digit in base 16, which uses 0 to 9 and a to f.');
    expect(errorOf('0x-ff', 16)).toBe('The minus sign must come first.');
  });

  it('names the first character that is not a digit in the base', () => {
    expect(errorOf('102', 2)).toBe('"2" is not a digit in base 2, which uses 0 and 1.');
    expect(errorOf('1289', 8)).toBe('"8" is not a digit in base 8, which uses 0 to 7.');
    expect(errorOf('12a', 10)).toBe('"a" is not a digit in base 10, which uses 0 to 9.');
    expect(errorOf('fg', 16)).toBe('"g" is not a digit in base 16, which uses 0 to 9 and a to f.');
    expect(errorOf('1a', 11)).toBe(null);
    expect(errorOf('1b', 11)).toBe('"b" is not a digit in base 11, which uses 0 to 9 and a.');
  });

  it('shows the character as it was typed', () => {
    expect(errorOf('1G', 16)).toBe('"G" is not a digit in base 16, which uses 0 to 9 and a to f.');
  });

  it('rejects characters that are not digits in any base', () => {
    expect(errorOf('1.5', 10)).toBe('"." is not a digit in base 10, which uses 0 to 9.');
    expect(errorOf('1,000', 10)).toBe('"," is not a digit in base 10, which uses 0 to 9.');
    expect(errorOf('+5', 10)).toBe('"+" is not a digit in base 10, which uses 0 to 9.');
    expect(errorOf('zz!', 36)).toBe('"!" is not a digit in base 36, which uses 0 to 9 and a to z.');
    expect(errorOf('1e3', 10)).toBe('"e" is not a digit in base 10, which uses 0 to 9.');
  });

  it('does not take look-alike characters for digits', () => {
    // Arabic-Indic one, full-width one, and the Kelvin sign, whose lowercase is "k".
    expect(errorOf('١', 10)).toBe('"١" is not a digit in base 10, which uses 0 to 9.');
    expect(errorOf('１', 10)).toBe('"１" is not a digit in base 10, which uses 0 to 9.');
    expect(errorOf('K', 36)).toBe('"K" is not a digit in base 36, which uses 0 to 9 and a to z.');
    expect(errorOf('1😀', 10)).toBe('"😀" is not a digit in base 10, which uses 0 to 9.');
  });

  it('rejects a minus sign anywhere but the start', () => {
    expect(errorOf('1-2', 10)).toBe('The minus sign must come first.');
    expect(errorOf('--5', 10)).toBe('The minus sign must come first.');
    expect(errorOf('5-', 10)).toBe('The minus sign must come first.');
  });

  it('rejects input with no digits', () => {
    expect(errorOf('', 10)).toBe('Enter a number.');
    expect(errorOf('  \n', 10)).toBe('Enter a number.');
    expect(errorOf('_', 10)).toBe('Enter a number.');
    expect(errorOf('-', 10)).toBe('Enter digits after the minus sign.');
    expect(errorOf('0x', 16)).toBe('Enter digits after 0x.');
    expect(errorOf('-0b', 2)).toBe('Enter digits after 0b.');
    expect(errorOf('0O', 8)).toBe('Enter digits after 0o.');
  });

  it('reads the smallest and largest bases', () => {
    expect(parsed('101', MIN_BASE)).toBe(5n);
    expect(parsed('z', MAX_BASE)).toBe(35n);
    expect(parsed('10', MAX_BASE)).toBe(36n);
  });

  it('throws for a base outside 2 to 36', () => {
    for (const base of [1, 37, 0, -2, 2.5, NaN]) {
      expect(() => parseInteger('1', base)).toThrow(RangeError);
    }
  });
});

describe('formatInteger', () => {
  it('writes a number in the given base', () => {
    expect(formatInteger(255n, 2)).toBe('11111111');
    expect(formatInteger(255n, 8)).toBe('377');
    expect(formatInteger(255n, 10)).toBe('255');
    expect(formatInteger(255n, 16)).toBe('ff');
    expect(formatInteger(255n, 36)).toBe('73');
  });

  it('writes digits above 9 in lowercase', () => {
    expect(formatInteger(0xdeadbeefn, 16)).toBe('deadbeef');
    expect(formatInteger(35n, 36)).toBe('z');
  });

  it('writes zero as a single digit in every base', () => {
    for (let base = MIN_BASE; base <= MAX_BASE; base++) {
      expect(formatInteger(0n, base)).toBe('0');
    }
  });

  it('writes negative numbers with a minus sign', () => {
    expect(formatInteger(-255n, 16)).toBe('-ff');
    expect(formatInteger(-8n, 2)).toBe('-1000');
  });

  it('writes values beyond 64 bits exactly', () => {
    expect(formatInteger(2n ** 64n, 10)).toBe('18446744073709551616');
    expect(formatInteger(2n ** 64n, 16)).toBe('1' + '0'.repeat(16));
    expect(formatInteger(2n ** 64n, 2)).toBe('1' + '0'.repeat(64));
    expect(formatInteger(2n ** 256n - 1n, 16)).toBe('f'.repeat(64));
    expect(formatInteger(9007199254740993n, 10)).toBe('9007199254740993');
  });

  it('throws for a base outside 2 to 36', () => {
    for (const base of [1, 37, 0, -2, 2.5, NaN]) {
      expect(() => formatInteger(1n, base)).toThrow(RangeError);
    }
  });
});

describe('round trips', () => {
  const values = [
    0n,
    1n,
    -1n,
    35n,
    36n,
    255n,
    -4096n,
    2n ** 53n + 1n,
    2n ** 64n - 1n,
    2n ** 64n,
    -(2n ** 127n),
    // 1,000 decimal digits.
    10n ** 999n + 7n,
    -(3n ** 700n),
  ];

  it('reads back what it wrote, in every base', () => {
    for (const value of values) {
      for (let base = MIN_BASE; base <= MAX_BASE; base++) {
        expect(parsed(formatInteger(value, base), base)).toBe(value);
      }
    }
  });

  it('converts through a chain of bases without loss', () => {
    const start = 'zyxwvutsrqponmlkjihgfedcba9876543210';
    let text = start;
    let from = 36;
    for (const to of [2, 7, 10, 16, 31, 36]) {
      text = formatInteger(parsed(text, from), to);
      from = to;
    }
    expect(text).toBe(start);
  });

  it('reads uppercase output back to the same value', () => {
    const value = 2n ** 200n - 12345n;
    for (let base = 11; base <= MAX_BASE; base++) {
      expect(parsed(formatInteger(value, base).toUpperCase(), base)).toBe(value);
    }
  });
});

describe('digitRange', () => {
  it('describes the digits of a base', () => {
    expect(digitRange(2)).toBe('0 and 1');
    expect(digitRange(3)).toBe('0 to 2');
    expect(digitRange(10)).toBe('0 to 9');
    expect(digitRange(11)).toBe('0 to 9 and a');
    expect(digitRange(12)).toBe('0 to 9 and a to b');
    expect(digitRange(36)).toBe('0 to 9 and a to z');
  });
});
