import {
  asPercentage,
  type Decimal,
  formatDecimal,
  parseNumber,
  parsePercentage,
  percentageChange,
  percentageOf,
} from './percentage';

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
const format = (value: Decimal | null) => (value ? formatDecimal(value) : null);
const of = (percentage: string, whole: string) => format(percentageOf(number(percentage), number(whole)));
const as = (part: string, whole: string) => format(asPercentage(number(part), number(whole)));
const change = (from: string, to: string) => format(percentageChange(number(from), number(to)));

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

describe('parsePercentage', () => {
  it('allows a percent sign at the end', () => {
    expect(parsePercentage('12.5%')).toEqual(parseNumber('12.5'));
    expect(parsePercentage('12.5 % ')).toEqual(parseNumber('12.5'));
    expect(parsePercentage('12.5')).toEqual(parseNumber('12.5'));
    expect(parsePercentage('%')).toEqual({ ok: true, value: null });
  });

  it('rejects a percent sign anywhere else', () => {
    expect(parsePercentage('%5').ok).toBe(false);
    expect(parsePercentage('5%%').ok).toBe(false);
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

describe('percentageOf', () => {
  it('takes a percentage of a number', () => {
    expect(of('10', '200')).toBe('20');
    expect(of('12.5', '80')).toBe('10');
    expect(of('150', '40')).toBe('60');
    expect(of('0', '40')).toBe('0');
    expect(of('40', '0')).toBe('0');
  });

  it('follows the signs', () => {
    expect(of('-10', '200')).toBe('-20');
    expect(of('10', '-200')).toBe('-20');
    expect(of('-10', '-200')).toBe('20');
    expect(of('-10', '0')).toBe('0');
  });

  it('is exact where floating point is not', () => {
    // In floating point the first two are 0.07700000000000001 and 1.2100000000000002.
    expect(of('7', '1.1')).toBe('0.077');
    expect(of('110', '1.1')).toBe('1.21');
    expect(of('0.1', '0.2')).toBe('0.0002');
    expect(of('100', '9007199254740993')).toBe('9007199254740993');
    expect(of('0.000001', '0.000001')).toBe('0.00000000000001');
  });
});

describe('asPercentage', () => {
  it('expresses one number as a percentage of another', () => {
    expect(as('30', '200')).toBe('15');
    expect(as('200', '30')).toBe('666.6666666667');
    expect(as('0', '5')).toBe('0');
    expect(as('0.3', '0.1')).toBe('300');
    expect(as('0.07', '1')).toBe('7');
    expect(as('1', '0.004')).toBe('25000');
  });

  it('follows the signs', () => {
    expect(as('-30', '200')).toBe('-15');
    expect(as('30', '-200')).toBe('-15');
    expect(as('-30', '-200')).toBe('15');
    expect(as('0', '-200')).toBe('0');
  });

  it('rounds a division that does not come out even, half away from zero', () => {
    expect(as('1', '3')).toBe('33.3333333333');
    expect(as('2', '3')).toBe('66.6666666667');
    expect(as('-2', '3')).toBe('-66.6666666667');
    expect(as('100.00000000005', '100')).toBe('100.0000000001');
    expect(as('-100.00000000005', '100')).toBe('-100.0000000001');
  });

  it('keeps the digits of a tiny result', () => {
    expect(as('1', '1000000000000000')).toBe('0.0000000000001');
    expect(as('1', '3000000000000000')).toBe('0.00000000000003333333333');
  });

  it('has no answer out of zero', () => {
    expect(as('5', '0')).toBeNull();
    expect(as('0', '0')).toBeNull();
    expect(as('5', '-0.00')).toBeNull();
  });
});

describe('percentageChange', () => {
  it('is positive for an increase and negative for a decrease', () => {
    expect(change('80', '100')).toBe('25');
    expect(change('100', '80')).toBe('-20');
    expect(change('50', '50')).toBe('0');
    expect(change('50', '0')).toBe('-100');
    expect(change('3', '4')).toBe('33.3333333333');
  });

  it('is exact where floating point is not', () => {
    expect(change('0.1', '0.3')).toBe('200');
    expect(change('0.3', '0.1')).toBe('-66.6666666667');
    expect(change('1.1', '1.21')).toBe('10');
    expect(change('0.30', '0.3')).toBe('0');
  });

  it('measures against the size of a negative number', () => {
    expect(change('-50', '-25')).toBe('50');
    expect(change('-50', '-75')).toBe('-50');
    expect(change('-50', '50')).toBe('200');
    expect(change('50', '-50')).toBe('-200');
  });

  it('has no answer from zero', () => {
    expect(change('0', '5')).toBeNull();
    expect(change('0', '0')).toBeNull();
    expect(change('0.0', '-5')).toBeNull();
  });
});
