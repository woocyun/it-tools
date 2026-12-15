import {
  divideDecimal,
  exactSquareRoot,
  float,
  formatValue,
  integerSquareRoot,
  MAX_EXACT_DIGITS,
  parseLiteral,
  roundDecimal,
  type MathValue,
} from './value';

const d = (digits: bigint, scale = 0) => ({ digits, scale });

function text(value: MathValue): string {
  return formatValue(value).full;
}

describe('parseLiteral', () => {
  it('reads literals exactly', () => {
    expect(parseLiteral('0.1')).toEqual({ kind: 'exact', value: d(1n, 1) });
    expect(parseLiteral('1.50')).toEqual({ kind: 'exact', value: d(15n, 1) });
    expect(parseLiteral('2.5e3')).toEqual({ kind: 'exact', value: d(2500n) });
    expect(parseLiteral('25e-3')).toEqual({ kind: 'exact', value: d(25n, 3) });
  });

  it('turns exponents too large to write out into floats', () => {
    expect(parseLiteral(`1e${MAX_EXACT_DIGITS + 1}`)).toEqual({ kind: 'float', value: Infinity });
    expect(text(parseLiteral(`1e-${MAX_EXACT_DIGITS + 1}`))).toBe('0');
  });
});

describe('divideDecimal', () => {
  it('divides when the quotient ends', () => {
    expect(divideDecimal(d(1n), d(8n))).toEqual(d(125n, 3));
    expect(divideDecimal(d(3n, 1), d(1n, 1))).toEqual(d(3n));
    expect(divideDecimal(d(-1n), d(4n))).toEqual(d(-25n, 2));
    expect(divideDecimal(d(1n), d(-4n))).toEqual(d(-25n, 2));
    expect(divideDecimal(d(6n), d(30n))).toEqual(d(2n, 1));
  });

  it('gives up when it does not', () => {
    expect(divideDecimal(d(1n), d(3n))).toBeNull();
    expect(divideDecimal(d(1n), d(7n, 1))).toBeNull();
  });
});

describe('roundDecimal', () => {
  it('rounds in three ways', () => {
    expect(roundDecimal(d(25n, 1), 0, 'half')).toEqual(d(3n));
    expect(roundDecimal(d(-25n, 1), 0, 'half')).toEqual(d(-3n));
    expect(roundDecimal(d(-21n, 1), 0, 'floor')).toEqual(d(-3n));
    expect(roundDecimal(d(21n, 1), 0, 'ceil')).toEqual(d(3n));
    expect(roundDecimal(d(-29n, 1), 0, 'ceil')).toEqual(d(-2n));
    expect(roundDecimal(d(1250n), -2, 'half')).toEqual(d(1300n));
  });
});

describe('square roots', () => {
  it('finds whole square roots of large numbers', () => {
    expect(integerSquareRoot(0n)).toBe(0n);
    expect(integerSquareRoot(1n)).toBe(1n);
    expect(integerSquareRoot(15n)).toBe(3n);
    expect(integerSquareRoot(16n)).toBe(4n);
    const big = 10n ** 200n + 12345n;
    expect(integerSquareRoot(big * big)).toBe(big);
    expect(integerSquareRoot(big * big - 1n)).toBe(big - 1n);
  });

  it('finds exact decimal roots', () => {
    expect(exactSquareRoot(d(225n, 2))).toEqual(d(15n, 1));
    expect(exactSquareRoot(d(4n, 2))).toEqual(d(2n, 1));
    expect(exactSquareRoot(d(4n, 1))).toBeNull();
    expect(exactSquareRoot(d(-4n))).toBeNull();
  });
});

describe('formatValue', () => {
  it('shows floats to 15 significant digits and copies them whole', () => {
    expect(formatValue({ kind: 'float', value: 0.1 + 0.2 })).toEqual({ shown: '0.3', full: '0.30000000000000004' });
    expect(formatValue({ kind: 'float', value: 1.5e300 })).toEqual({ shown: '1.5e300', full: '1.5e300' });
    expect(formatValue({ kind: 'float', value: -2.5e-10 })).toEqual({ shown: '-2.5e-10', full: '-2.5e-10' });
  });

  it('keeps whole floats exact', () => {
    expect(float(42)).toEqual({ kind: 'exact', value: d(42n) });
    expect(float(2 ** 60).kind).toBe('float');
  });

  it('writes exact values plainly or in scientific notation', () => {
    expect(formatValue({ kind: 'exact', value: d(0n, 3) })).toEqual({ shown: '0', full: '0' });
    expect(formatValue({ kind: 'exact', value: d(-1500n, 3) })).toEqual({ shown: '-1.5', full: '-1.5' });
    expect(formatValue({ kind: 'exact', value: d(123456789n, 40) })).toEqual({
      shown: '1.23456789e-32',
      full: '1.23456789e-32',
    });
    expect(formatValue({ kind: 'exact', value: d(10n ** 45n + 1n) })).toEqual({
      shown: '1e45',
      full: `1${'0'.repeat(44)}1`,
    });
    expect(formatValue({ kind: 'exact', value: d(9999999999999999n, 0) }).shown).toBe('9999999999999999');
    expect(formatValue({ kind: 'exact', value: d(99999999999999999n, 60) }).shown).toBe('1e-43');
  });
});
