import { type Decimal, divide, formatDecimal, parseNumber } from './decimal';

function number(input: string): Decimal {
  const result = parseNumber(input);
  if (!result.ok) throw new Error(result.error);
  if (!result.value) throw new Error(`No number in "${input}".`);
  return result.value;
}

function errorOf(input: string): string | null {
  const result = parseNumber(input);
  return result.ok ? null : result.error;
}

const read = (input: string) => formatDecimal(number(input));

describe('parseNumber', () => {
  it('reads whole and decimal numbers', () => {
    expect(number('42')).toEqual({ digits: 42n, scale: 0 });
    expect(number('12.5')).toEqual({ digits: 125n, scale: 1 });
    expect(number('0.05')).toEqual({ digits: 5n, scale: 2 });
  });

  it('reads a comma as the decimal separator', () => {
    expect(number('12,5')).toEqual(number('12.5'));
    expect(number('-0,25')).toEqual(number('-0.25'));
    expect(read('1,000')).toBe('1');
  });

  it('reads signs', () => {
    expect(read('-3.5')).toBe('-3.5');
    expect(read('+3.5')).toBe('3.5');
    expect(read('\u22123.5')).toBe('-3.5');
    expect(read('-0')).toBe('0');
  });

  it('reads a number with digits on only one side of the separator', () => {
    expect(read('5.')).toBe('5');
    expect(read('5,')).toBe('5');
    expect(read('.5')).toBe('0.5');
    expect(read('-,5')).toBe('-0.5');
  });

  it('ignores spaces and extra zeros', () => {
    expect(read(' 1 000 ')).toBe('1000');
    expect(read('1\u00a0000')).toBe('1000');
    expect(read('007.500')).toBe('7.5');
  });

  it('finds no number, and no error, in empty or unfinished input', () => {
    for (const input of ['', '  ', '-', '+', '.', ',', '-.', '-,']) {
      expect(parseNumber(input)).toEqual({ ok: true, value: null });
    }
  });

  it('rejects a second separator', () => {
    const error = 'Use one decimal separator and no thousands separators.';
    expect(errorOf('1.2.3')).toBe(error);
    expect(errorOf('1,234.56')).toBe(error);
    expect(errorOf('1,234,567')).toBe(error);
  });

  it('rejects a misplaced minus sign', () => {
    expect(errorOf('5-')).toBe('The minus sign must come first.');
    expect(errorOf('--5')).toBe('The minus sign must come first.');
  });

  it('names a character that does not belong', () => {
    expect(errorOf('12a')).toBe('"a" cannot be part of a number.');
    expect(errorOf('1e5')).toBe('"e" cannot be part of a number.');
    expect(errorOf('10%')).toBe('"%" cannot be part of a number.');
    expect(errorOf('😀')).toBe('"😀" cannot be part of a number.');
  });
});

describe('formatDecimal', () => {
  it('writes plain decimals without trailing zeros', () => {
    expect(formatDecimal({ digits: 1500n, scale: 2 })).toBe('15');
    expect(formatDecimal({ digits: 1050n, scale: 2 })).toBe('10.5');
    expect(formatDecimal({ digits: 5n, scale: 3 })).toBe('0.005');
    expect(formatDecimal({ digits: 100n, scale: 0 })).toBe('100');
  });

  it('writes zero without a sign', () => {
    expect(formatDecimal({ digits: 0n, scale: 0 })).toBe('0');
    expect(formatDecimal({ digits: -0n, scale: 4 })).toBe('0');
  });

  it('writes negative numbers', () => {
    expect(formatDecimal({ digits: -5n, scale: 1 })).toBe('-0.5');
    expect(formatDecimal({ digits: -1200n, scale: 1 })).toBe('-120');
  });
});

describe('divide', () => {
  const quotient = (numerator: bigint, denominator: bigint) => formatDecimal(divide(numerator, denominator));

  it('is exact when the division comes out even', () => {
    expect(quotient(6n, 3n)).toBe('2');
    expect(quotient(1n, 8n)).toBe('0.125');
    expect(quotient(0n, 7n)).toBe('0');
  });

  it('follows the signs', () => {
    expect(quotient(-1n, 8n)).toBe('-0.125');
    expect(quotient(1n, -8n)).toBe('-0.125');
    expect(quotient(-1n, -8n)).toBe('0.125');
    expect(quotient(0n, -8n)).toBe('0');
  });

  it('rounds to 10 decimal places, half away from zero', () => {
    expect(quotient(5n, 3n)).toBe('1.6666666667');
    expect(quotient(-5n, 3n)).toBe('-1.6666666667');
    expect(quotient(100000000005n, 100000000000n)).toBe('1.0000000001');
  });

  it('keeps the digits of a tiny quotient', () => {
    expect(quotient(1n, 3000000000000n)).toBe('0.0000000000003333333333');
  });
});
