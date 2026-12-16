import type { RandomBytes } from '@/crypto/random';

import {
  check,
  drawNumbers,
  formatNumber,
  type Input,
  joinNumbers,
  LIMIT,
  MAX_COUNT,
  MAX_DECIMALS,
  rangeSize,
  readBound,
  readCount,
  type Settings,
  sortNumbers,
  stepText,
  rangeNote,
} from './random-numbers';

const zeros: RandomBytes = (count) => new Uint8Array(count);
const ones: RandomBytes = (count) => new Uint8Array(count).fill(0xff);

/** A source that returns every 16-bit number once, in order, two bytes at a time, then starts again. */
function counting(): RandomBytes {
  let next = 0;
  return (count) => {
    const bytes = new Uint8Array(count);
    for (let index = 0; index < count; index += 2) {
      bytes[index] = next >> 8;
      if (index + 1 < count) bytes[index + 1] = next & 0xff;
      next = (next + 1) % 65536;
    }
    return bytes;
  };
}

/** A deterministic source that looks random: a 32-bit xorshift generator. */
function xorshift(seed: number): RandomBytes {
  let state = seed >>> 0 || 1;
  return (count) =>
    Uint8Array.from({ length: count }, () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      state >>>= 0;
      return state & 0xff;
    });
}

const input = (changes: Partial<Input> = {}): Input => ({
  minText: '1',
  maxText: '100',
  countText: '1',
  decimals: 0,
  repeats: true,
  ...changes,
});

const settings = (changes: Partial<Settings> = {}): Settings => ({
  min: 1,
  max: 100,
  count: 1,
  decimals: 0,
  repeats: true,
  ...changes,
});

describe('readBound', () => {
  it('reads whole numbers with an optional sign', () => {
    expect(readBound('42', 'minimum')).toEqual({ ok: true, value: 42 });
    expect(readBound(' -20 ', 'minimum')).toEqual({ ok: true, value: -20 });
    expect(readBound('+7', 'maximum')).toEqual({ ok: true, value: 7 });
    expect(readBound('007', 'maximum')).toEqual({ ok: true, value: 7 });
  });

  it('takes a minus sign or a dash for the sign, and never gives -0', () => {
    expect(readBound('−5', 'minimum')).toEqual({ ok: true, value: -5 });
    expect(readBound('–5', 'minimum')).toEqual({ ok: true, value: -5 });
    const zero = readBound('-0', 'minimum');
    expect(zero.ok && Object.is(zero.value, 0)).toBe(true);
  });

  it('includes both limits', () => {
    expect(readBound('-1000000', 'minimum')).toEqual({ ok: true, value: -LIMIT });
    expect(readBound('1000000', 'maximum')).toEqual({ ok: true, value: LIMIT });
  });

  it('asks for a missing number', () => {
    expect(readBound('', 'minimum')).toEqual({ ok: false, error: 'Enter a minimum.' });
    expect(readBound('  ', 'maximum')).toEqual({ ok: false, error: 'Enter a maximum.' });
  });

  it('explains text that is not a whole number', () => {
    for (const text of ['abc', '-', '1e3', '0x10', '1 2', '--1', '5-']) {
      expect(readBound(text, 'minimum')).toEqual({
        ok: false,
        error: 'The minimum must be a whole number, such as 1 or -20.',
      });
    }
  });

  it('asks for numbers without thousands separators', () => {
    for (const text of ['1,000', '-10 000', '1,000,000']) {
      expect(readBound(text, 'minimum')).toEqual({
        ok: false,
        error: 'The minimum must be typed without thousands separators, such as 10000.',
      });
    }
  });

  it('points numbers with decimals to the decimal places option', () => {
    for (const text of ['1.5', '-0,25', '.5', '3.']) {
      expect(readBound(text, 'maximum')).toEqual({
        ok: false,
        error: 'The maximum must be a whole number. For numbers with decimals, set the decimal places below.',
      });
    }
  });

  it('refuses numbers past the limits', () => {
    for (const text of ['1000001', '-1000001', '99999999999999999999']) {
      expect(readBound(text, 'minimum')).toEqual({
        ok: false,
        error: 'The minimum must be from -1,000,000 to 1,000,000.',
      });
    }
  });
});

describe('readCount', () => {
  it('reads 1 to 1,000', () => {
    expect(readCount('1')).toEqual({ ok: true, value: 1 });
    expect(readCount(' 1000 ')).toEqual({ ok: true, value: MAX_COUNT });
  });

  it('asks for a missing count and refuses anything else', () => {
    expect(readCount('')).toEqual({ ok: false, error: 'Enter how many numbers to draw.' });
    for (const text of ['0', '1001', '-1', '2.5', 'ten']) {
      expect(readCount(text)).toEqual({ ok: false, error: 'Draw from 1 to 1,000 numbers at a time.' });
    }
  });
});

describe('rangeSize and stepText', () => {
  it('counts both ends, in steps of the decimal places', () => {
    expect(rangeSize(1, 100, 0)).toBe(100);
    expect(rangeSize(5, 5, 0)).toBe(1);
    expect(rangeSize(-3, 3, 0)).toBe(7);
    expect(rangeSize(0, 1, 1)).toBe(11);
    expect(rangeSize(5, 5, 3)).toBe(1);
    expect(rangeSize(-LIMIT, LIMIT, MAX_DECIMALS)).toBe(2_000_000_000_001);
    expect(Number.isSafeInteger(rangeSize(-LIMIT, LIMIT, MAX_DECIMALS))).toBe(true);
  });

  it('writes the step', () => {
    expect(stepText(0)).toBe('1');
    expect(stepText(1)).toBe('0.1');
    expect(stepText(3)).toBe('0.001');
  });
});

describe('rangeNote', () => {
  it('says whole numbers when no decimal places are set', () => {
    expect(rangeNote(0)).toBe('Whole numbers from -1,000,000 to 1,000,000, both ends included.');
    expect(rangeNote(0, 100)).toBe(
      'Whole numbers from -1,000,000 to 1,000,000, both ends included. This range holds 100 numbers.',
    );
    expect(rangeNote(0, 1)).toMatch(/holds 1 number\.$/);
  });

  it('does not call the numbers drawn whole when decimal places are set', () => {
    expect(rangeNote(2, 9901)).toBe(
      'The ends are whole numbers from -1,000,000 to 1,000,000. Numbers are drawn between them with 2 decimal places, both ends included. This range holds 9,901 numbers in steps of 0.01.',
    );
    expect(rangeNote(1)).toContain('with 1 decimal place,');
    expect(rangeNote(3)).not.toMatch(/^Whole numbers/);
  });
});

describe('check', () => {
  it('accepts the starting values', () => {
    expect(check(input())).toEqual({ ok: true, settings: settings(), size: 100 });
  });

  it('gives the size of negative, mixed-sign and single-value ranges', () => {
    expect(check(input({ minText: '-50', maxText: '-10' }))).toMatchObject({ ok: true, size: 41 });
    expect(check(input({ minText: '-5', maxText: '5' }))).toMatchObject({ ok: true, size: 11 });
    expect(check(input({ minText: '7', maxText: '7' }))).toMatchObject({ ok: true, size: 1 });
    expect(check(input({ minText: '0', maxText: '1', decimals: 2 }))).toMatchObject({ ok: true, size: 101 });
  });

  it('asks for both bounds at once when both are empty', () => {
    expect(check(input({ minText: '', maxText: ' ' }))).toEqual({
      ok: false,
      error: 'Enter a minimum and a maximum.',
      part: 'range',
    });
    expect(check(input({ minText: '' }))).toEqual({ ok: false, error: 'Enter a minimum.', part: 'range' });
    expect(check(input({ maxText: '' }))).toEqual({ ok: false, error: 'Enter a maximum.', part: 'range' });
  });

  it('passes on the problem with a field', () => {
    expect(check(input({ minText: 'x' }))).toEqual({
      ok: false,
      error: 'The minimum must be a whole number, such as 1 or -20.',
      part: 'range',
    });
    expect(check(input({ maxText: '2000000' }))).toEqual({
      ok: false,
      error: 'The maximum must be from -1,000,000 to 1,000,000.',
      part: 'range',
    });
    expect(check(input({ countText: '0' }))).toEqual({
      ok: false,
      error: 'Draw from 1 to 1,000 numbers at a time.',
      part: 'options',
    });
    expect(check(input({ countText: '' }))).toEqual({
      ok: false,
      error: 'Enter how many numbers to draw.',
      part: 'options',
    });
  });

  it('says when the minimum is above the maximum', () => {
    expect(check(input({ minText: '10', maxText: '-10' }))).toEqual({
      ok: false,
      error: 'The minimum is above the maximum.',
      part: 'range',
    });
  });

  it('says when the range is too small for no repeats, counting in the decimal places', () => {
    expect(check(input({ minText: '1', maxText: '5', countText: '10', repeats: false }))).toEqual({
      ok: false,
      error: 'The range holds only 5 numbers, fewer than the 10 asked for. Allow repeats or widen the range.',
      part: 'options',
    });
    expect(check(input({ minText: '3', maxText: '3', countText: '2', repeats: false }))).toEqual({
      ok: false,
      error: 'The range holds only 1 number, fewer than the 2 asked for. Allow repeats or widen the range.',
      part: 'options',
    });
    expect(check(input({ minText: '0', maxText: '1', countText: '1000', decimals: 2, repeats: false }))).toEqual({
      ok: false,
      error:
        'The range holds only 101 numbers in steps of 0.01, fewer than the 1,000 asked for. Allow repeats or widen the range.',
      part: 'options',
    });
  });

  it('allows as many numbers as the range holds, and any number with repeats', () => {
    expect(check(input({ minText: '1', maxText: '5', countText: '5', repeats: false }))).toMatchObject({ ok: true });
    expect(check(input({ minText: '0', maxText: '1', countText: '11', decimals: 1, repeats: false }))).toMatchObject({
      ok: true,
    });
    expect(check(input({ minText: '3', maxText: '3', countText: '1000' }))).toMatchObject({ ok: true, size: 1 });
  });
});

describe('drawNumbers', () => {
  it('stays inside the range and reaches both ends', () => {
    expect(drawNumbers(settings({ count: 3 }), zeros)).toEqual([1, 1, 1]);
    // 100 does not divide 65536, so a source of ones is thrown away; take a range that does.
    expect(drawNumbers(settings({ min: 1, max: 256, count: 2 }), ones)).toEqual([256, 256]);
    const source = xorshift(5);
    const seen = new Set<number>();
    for (let round = 0; round < 50; round++) {
      for (const value of drawNumbers(settings({ count: MAX_COUNT }), source)) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(100);
        seen.add(value);
      }
    }
    expect(seen.size).toBe(100);
  });

  it('draws negative and mixed-sign ranges', () => {
    const source = xorshift(11);
    const negative = new Set(drawNumbers(settings({ min: -20, max: -11, count: 500 }), source));
    expect([...negative].sort((a, b) => a - b)).toEqual([-20, -19, -18, -17, -16, -15, -14, -13, -12, -11]);
    const mixed = new Set(drawNumbers(settings({ min: -2, max: 2, count: 500 }), source));
    expect([...mixed].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
  });

  it('draws the one number of a single-value range', () => {
    expect(drawNumbers(settings({ min: -7, max: -7, count: 4 }), xorshift(1))).toEqual([-7, -7, -7, -7]);
    expect(drawNumbers(settings({ min: 9, max: 9, count: 1, repeats: false }), xorshift(1))).toEqual([9]);
  });

  it('never repeats without repeats, even when asked for the whole range', () => {
    const source = xorshift(42);
    for (let round = 0; round < 100; round++) {
      const all = drawNumbers(settings({ min: -3, max: 6, count: 10, repeats: false }), source);
      expect([...all].sort((a, b) => a - b)).toEqual([-3, -2, -1, 0, 1, 2, 3, 4, 5, 6]);
    }
    const some = drawNumbers(settings({ min: 1, max: 1000, count: 1000, repeats: false }), source);
    expect(new Set(some).size).toBe(1000);
  });

  it('draws 1,000 different numbers from a huge range without listing it', () => {
    const drawn = drawNumbers(
      settings({ min: -LIMIT, max: LIMIT, count: MAX_COUNT, decimals: MAX_DECIMALS, repeats: false }),
      xorshift(3),
    );
    expect(new Set(drawn).size).toBe(MAX_COUNT);
    for (const value of drawn) {
      expect(Number.isSafeInteger(value)).toBe(true);
      expect(Math.abs(value)).toBeLessThanOrEqual(LIMIT * 10 ** MAX_DECIMALS);
    }
  });

  it('works in steps of the decimal places', () => {
    const all = drawNumbers(settings({ min: 0, max: 1, count: 11, decimals: 1, repeats: false }), xorshift(8));
    expect([...all].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(all.map((value) => formatNumber(value, 1)).sort()).toContain('1.0');
    const negative = drawNumbers(settings({ min: -1, max: 0, count: 101, decimals: 2, repeats: false }), xorshift(9));
    expect(Math.min(...negative)).toBe(-100);
    expect(Math.max(...negative)).toBe(0);
  });

  it('gives each number of a small range exactly equally often over every 16-bit number', () => {
    // 65535 = 3 * 21845 draws with a bound of 3 use every 16-bit number but the one thrown away.
    const source = counting();
    const counts = new Map<number, number>();
    for (let draw = 0; draw < 65535; draw++) {
      const [value] = drawNumbers(settings({ min: -1, max: 1 }), source);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    expect(Object.fromEntries(counts)).toEqual({ '-1': 21845, 0: 21845, 1: 21845 });
  });

  it('spreads numbers about evenly with and without repeats', () => {
    for (const repeats of [true, false]) {
      const source = xorshift(2024);
      const counts = new Array<number>(10).fill(0);
      for (let draw = 0; draw < 20000; draw++) {
        for (const value of drawNumbers(settings({ min: -5, max: 4, count: 3, repeats }), source)) counts[value + 5]++;
      }
      // 6000 each on average; a few percent either way is chance.
      for (const count of counts) expect(Math.abs(count - 6000)).toBeLessThan(300);
    }
  });

  it('puts each number first about equally often without repeats', () => {
    const source = xorshift(77);
    const firsts = new Array<number>(5).fill(0);
    for (let draw = 0; draw < 20000; draw++) {
      firsts[drawNumbers(settings({ min: 0, max: 4, count: 5, repeats: false }), source)[0]]++;
    }
    for (const count of firsts) expect(Math.abs(count - 4000)).toBeLessThan(250);
  });

  it('spreads decimals over the whole range', () => {
    const source = xorshift(31);
    const halves = [0, 0];
    for (const value of drawNumbers(settings({ min: 0, max: 1, count: 1000, decimals: 3 }), source)) {
      halves[value < 500 ? 0 : 1]++;
    }
    for (const count of halves) expect(Math.abs(count - 500)).toBeLessThan(60);
  });

  it('refuses settings it cannot draw', () => {
    expect(() => drawNumbers(settings({ min: 5, max: 4 }), zeros)).toThrow('Invalid range');
    expect(() => drawNumbers(settings({ min: 1, max: 2, count: 3, repeats: false }), zeros)).toThrow('only 2');
    expect(() => drawNumbers(settings({ count: -1 }), zeros)).toThrow('Invalid count');
  });
});

describe('sortNumbers', () => {
  const drawn = [3, -1, 10, 3, 0];

  it('keeps the drawn order or sorts by value either way', () => {
    expect(sortNumbers(drawn, 'drawn')).toEqual([3, -1, 10, 3, 0]);
    expect(sortNumbers(drawn, 'ascending')).toEqual([-1, 0, 3, 3, 10]);
    expect(sortNumbers(drawn, 'descending')).toEqual([10, 3, 3, 0, -1]);
  });

  it('leaves the drawn numbers alone', () => {
    sortNumbers(drawn, 'ascending');
    expect(drawn).toEqual([3, -1, 10, 3, 0]);
  });
});

describe('formatNumber', () => {
  it('prints whole numbers as they are', () => {
    expect(formatNumber(42, 0)).toBe('42');
    expect(formatNumber(-1000000, 0)).toBe('-1000000');
    expect(formatNumber(-0, 0)).toBe('0');
  });

  it('prints every decimal place, with a plain minus sign', () => {
    expect(formatNumber(125, 2)).toBe('1.25');
    expect(formatNumber(5, 2)).toBe('0.05');
    expect(formatNumber(-5, 2)).toBe('-0.05');
    expect(formatNumber(-1250, 2)).toBe('-12.50');
    expect(formatNumber(0, 3)).toBe('0.000');
    expect(formatNumber(-LIMIT * 10 ** MAX_DECIMALS, MAX_DECIMALS)).toBe('-1000000.000000');
    expect(formatNumber(999_999_999_999, MAX_DECIMALS)).toBe('999999.999999');
  });
});

describe('joinNumbers', () => {
  const texts = ['-1.50', '2.00', '10.25'];

  it('puts the chosen separator between the numbers and none at the end', () => {
    expect(joinNumbers(texts, 'line')).toBe('-1.50\n2.00\n10.25');
    expect(joinNumbers(texts, 'comma')).toBe('-1.50,2.00,10.25');
    expect(joinNumbers(texts, 'comma-space')).toBe('-1.50, 2.00, 10.25');
    expect(joinNumbers(texts, 'space')).toBe('-1.50 2.00 10.25');
    expect(joinNumbers(texts, 'tab')).toBe('-1.50\t2.00\t10.25');
  });

  it('copies a single number as it is', () => {
    expect(joinNumbers(['7'], 'comma-space')).toBe('7');
  });
});
