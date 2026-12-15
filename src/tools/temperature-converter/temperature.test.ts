import { type Decimal, formatDecimal, parseNumber } from '@/decimal/decimal';

import { convert, getScale, isBelowAbsoluteZero, type ScaleId, scales } from './temperature';

function number(input: string): Decimal {
  const result = parseNumber(input);
  if (!result.ok) throw new Error(result.error);
  if (!result.value) throw new Error(`No number in "${input}".`);
  return result.value;
}

const to = (input: string, from: ScaleId, target: ScaleId) =>
  formatDecimal(convert(number(input), getScale(from), getScale(target)));

/** A temperature on every scale, in the order of `scales`. */
const all = (input: string, from: ScaleId) => scales.map((scale) => to(input, from, scale.id));

const below = (input: string, scale: ScaleId) => isBelowAbsoluteZero(number(input), getScale(scale));

const FREEZING = ['0', '32', '273.15', '491.67', '150', '0', '0', '7.5'];
const BOILING = ['100', '212', '373.15', '671.67', '0', '33', '80', '60'];
const ABSOLUTE_ZERO = ['-273.15', '-459.67', '0', '0', '559.725', '-90.1395', '-218.52', '-135.90375'];

describe('convert', () => {
  it.each([
    ['the freezing point of water', FREEZING],
    ['the boiling point of water', BOILING],
    ['absolute zero', ABSOLUTE_ZERO],
  ])('converts %s between every pair of scales', (_, expected) => {
    scales.forEach((scale, index) => {
      expect(all(expected[index], scale.id)).toEqual(expected);
    });
  });

  it('is exact where floating point is not', () => {
    expect(to('0.1', 'celsius', 'fahrenheit')).toBe('32.18');
    expect(to('0.1', 'celsius', 'kelvin')).toBe('273.25');
    expect(to('98.6', 'fahrenheit', 'celsius')).toBe('37');
    expect(to('37.1', 'celsius', 'fahrenheit')).toBe('98.78');
    expect(to('300.1', 'kelvin', 'celsius')).toBe('26.95');
  });

  it('converts negative numbers', () => {
    expect(to('-40', 'celsius', 'fahrenheit')).toBe('-40');
    expect(to('-40', 'fahrenheit', 'celsius')).toBe('-40');
    expect(to('-12.5', 'celsius', 'kelvin')).toBe('260.65');
    expect(to('-10', 'delisle', 'celsius')).toBe('106.6666666667');
  });

  it('reads a comma as the decimal separator', () => {
    expect(to('-12,5', 'celsius', 'fahrenheit')).toBe('9.5');
  });

  it('rounds an answer that does not come out even to 10 decimal places', () => {
    expect(to('100', 'fahrenheit', 'celsius')).toBe('37.7777777778');
    expect(to('0', 'fahrenheit', 'celsius')).toBe('-17.7777777778');
    expect(to('1', 'rankine', 'kelvin')).toBe('0.5555555556');
  });

  it('keeps the digits of a temperature just above absolute zero', () => {
    expect(to('0.000000000001', 'kelvin', 'rankine')).toBe('0.0000000000018');
    expect(to('-273.149999999999', 'celsius', 'kelvin')).toBe('0.000000000001');
  });

  it('keeps every digit of a large number', () => {
    expect(to('9007199254740993', 'celsius', 'kelvin')).toBe('9007199254741266.15');
  });

  it('gives back the number when the scale stays the same', () => {
    for (const { id } of scales) expect(to('12.34', id, id)).toBe('12.34');
  });
});

describe('isBelowAbsoluteZero', () => {
  it('allows exactly absolute zero on every scale', () => {
    scales.forEach((scale, index) => {
      expect(below(ABSOLUTE_ZERO[index], scale.id)).toBe(false);
    });
  });

  it('finds a temperature just below absolute zero', () => {
    expect(below('-273.1500001', 'celsius')).toBe(true);
    expect(below('-459.671', 'fahrenheit')).toBe(true);
    expect(below('-0.1', 'kelvin')).toBe(true);
    expect(below('-1', 'rankine')).toBe(true);
    expect(below('-90.14', 'newton')).toBe(true);
    expect(below('-218.53', 'reaumur')).toBe(true);
    expect(below('-135.904', 'romer')).toBe(true);
  });

  it('counts down on the Delisle scale, where a higher number is colder', () => {
    expect(below('559.726', 'delisle')).toBe(true);
    expect(below('559.724', 'delisle')).toBe(false);
    expect(below('-1000', 'delisle')).toBe(false);
  });

  it('allows ordinary temperatures', () => {
    expect(below('-273.1499999', 'celsius')).toBe(false);
    expect(below('0', 'celsius')).toBe(false);
    expect(below('0', 'kelvin')).toBe(false);
    expect(below('1000000', 'fahrenheit')).toBe(false);
  });
});
