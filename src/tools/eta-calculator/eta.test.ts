import { fixedZone, type TimeZone, utc } from '@/date/zone';
import { type Decimal, parseNumber } from '@/decimal/decimal';

import {
  byteSymbol,
  type ByteBase,
  describeRate,
  estimate,
  formatAmount,
  formatElapsedInput,
  formatStartInput,
  readAmount,
  readDuration,
  readStartTime,
  type Timing,
  unitSymbol,
  type WorkUnit,
} from './eta';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/** A zone like central Europe's in 2024: UTC+1, and UTC+2 from 31 March to 27 October, changing at 01:00 UTC. */
const SPRING = Date.UTC(2024, 2, 31, 1);
const AUTUMN = Date.UTC(2024, 9, 27, 1);
const europe: TimeZone = {
  name: 'Europe/Test',
  offsetAt: (ms) => (ms >= SPRING && ms < AUTUMN ? 7200 : 3600),
};
const newYork = fixedZone(-5 * 3600, 'America/Test');

/** 2024-03-10T14:00:00Z, which is 15:00 in `europe`. */
const NOW = Date.UTC(2024, 2, 10, 14);

const number = (text: string): Decimal => {
  const result = parseNumber(text);
  if (!result.ok || !result.value) throw new Error(`Not a number: ${text}`);
  return result.value;
};

const run = (
  total: string,
  done: string,
  timing: Timing,
  { unit = 'items', base = 1000, now = NOW, zone = europe }: { unit?: WorkUnit; base?: ByteBase; now?: number; zone?: TimeZone } = {},
) => estimate({ total: number(total), done: number(done), unit, base }, timing, now, zone);

const started = (msAgo: number, now = NOW): Timing => ({ kind: 'start', startMs: now - msAgo });

describe('units', () => {
  it('writes each unit, with binary prefixes for 1024', () => {
    expect(unitSymbol('items', 1000)).toBe('items');
    expect(unitSymbol('percent', 1024)).toBe('%');
    expect(byteSymbol('B', 1024)).toBe('B');
    expect(byteSymbol('KB', 1000)).toBe('KB');
    expect(byteSymbol('KB', 1024)).toBe('KiB');
    expect(byteSymbol('TB', 1024)).toBe('TiB');
  });
});

describe('formatAmount', () => {
  it('keeps three significant digits for small numbers and none after the point for large ones', () => {
    expect(formatAmount(0.012345)).toBe('0.0123');
    expect(formatAmount(12.5)).toBe('12.5');
    expect(formatAmount(1.0)).toBe('1');
    expect(formatAmount(4096.4)).toBe('4096');
    expect(formatAmount(1.234e20)).toBe('1.23e20');
  });
});

describe('describeRate', () => {
  it('picks a period that gives at least 1 item', () => {
    expect(describeRate(2 / SECOND, 'items', 1000)).toBe('2 items per second');
    expect(describeRate(30 / HOUR, 'items', 1000)).toBe('30 items per hour');
    expect(describeRate(6 / HOUR, 'items', 1000)).toBe('6 items per hour');
    expect(describeRate(0.5 / HOUR, 'items', 1000)).toBe('0.5 items per hour');
    expect(describeRate(1.5 / MINUTE, 'percent', 1000)).toBe('1.5% per minute');
  });

  it('gives bytes per second in the largest unit that fits', () => {
    expect(describeRate(500 / SECOND, 'B', 1000)).toBe('500 B/s');
    expect(describeRate(12.5 / SECOND, 'MB', 1000)).toBe('12.5 MB/s');
    expect(describeRate(1500 / SECOND, 'MB', 1000)).toBe('1.5 GB/s');
    expect(describeRate(1 / SECOND, 'KB', 1024)).toBe('1 KiB/s');
    expect(describeRate(2048 / SECOND, 'KB', 1024)).toBe('2 MiB/s');
    expect(describeRate(5e6 / SECOND, 'TB', 1000)).toBe('5000000 TB/s');
  });

  it('counts the same amount differently in each base', () => {
    // 1000 KB in a second is 1 MB/s counted in thousands, but less than 1 MiB/s.
    expect(describeRate(1000 / SECOND, 'KB', 1000)).toBe('1 MB/s');
    expect(describeRate(1000 / SECOND, 'KB', 1024)).toBe('1000 KiB/s');
  });
});

describe('readAmount', () => {
  it('reads a point or a comma', () => {
    expect(readAmount('12.5', 'total')).toEqual({ state: 'valid', value: { digits: 125n, scale: 1 } });
    expect(readAmount('12,5', 'total')).toEqual({ state: 'valid', value: { digits: 125n, scale: 1 } });
  });

  it('treats unfinished input as incomplete', () => {
    expect(readAmount('', 'total').state).toBe('empty');
    expect(readAmount('  ', 'total').state).toBe('empty');
    expect(readAmount('-', 'total').state).toBe('incomplete');
    expect(readAmount('.', 'total').state).toBe('incomplete');
  });

  it('rejects negative numbers and stray characters', () => {
    expect(readAmount('-5', 'amount done')).toEqual({ state: 'invalid', error: 'The amount done cannot be negative.' });
    expect(readAmount('5x', 'total')).toEqual({ state: 'invalid', error: '"x" cannot be part of a number.' });
  });
});

describe('readDuration', () => {
  const ms = (text: string) => {
    const result = readDuration(text);
    return result.state === 'valid' ? result.value : result.state;
  };

  it('reads hours and minutes, with optional seconds', () => {
    expect(ms('1:30')).toBe(90 * MINUTE);
    expect(ms('0:00:45')).toBe(45 * SECOND);
    expect(ms('100:00')).toBe(100 * HOUR);
  });

  it('reads numbers with units', () => {
    expect(ms('2h 5m')).toBe(2 * HOUR + 5 * MINUTE);
    expect(ms('90 s')).toBe(90 * SECOND);
    expect(ms('1.5 hours')).toBe(90 * MINUTE);
    expect(ms('1,5h')).toBe(90 * MINUTE);
    expect(ms('1 d 2 h')).toBe(26 * HOUR);
    expect(ms('3 MIN')).toBe(3 * MINUTE);
  });

  it('treats unfinished input as incomplete', () => {
    expect(ms('')).toBe('empty');
    expect(ms('90')).toBe('incomplete');
    expect(ms('1:')).toBe('incomplete');
    expect(ms('1:3')).toBe('incomplete');
    expect(ms('2 h 5')).toBe('incomplete');
    expect(ms('5 mi')).toBe('incomplete');
  });

  it('rejects what cannot be a duration', () => {
    expect(ms('-5 min')).toBe('invalid');
    expect(ms('1:75')).toBe('invalid');
    expect(ms('5 weeks')).toBe('invalid');
    expect(ms('5 x 3 s')).toBe('invalid');
    expect(ms('1 h 2 h')).toBe('invalid');
    expect(ms('soon')).toBe('invalid');
  });

  it('allows zero, which the estimate then explains', () => {
    expect(ms('0:00')).toBe(0);
  });
});

describe('readStartTime', () => {
  const read = (text: string, now = NOW, zone: TimeZone = europe) => readStartTime(text, now, zone);
  const ms = (text: string, now = NOW, zone: TimeZone = europe) => {
    const result = read(text, now, zone);
    return result.state === 'valid' ? result.value : result.state;
  };

  it('takes a time of day as today in the zone', () => {
    // 14:30 in UTC+1 is 13:30 UTC.
    expect(ms('14:30')).toBe(Date.UTC(2024, 2, 10, 13, 30));
    expect(ms('14:30:15')).toBe(Date.UTC(2024, 2, 10, 13, 30, 15));
    expect(ms('9:05', NOW, newYork)).toBe(Date.UTC(2024, 2, 10, 14, 5) - 24 * HOUR);
  });

  it('takes a time that has not come yet today as yesterday, crossing midnight', () => {
    // At 00:20 local time, a start at 23:40 was 40 minutes ago.
    const justAfterMidnight = Date.UTC(2024, 2, 10, 23, 20);
    const result = read('23:40', justAfterMidnight);
    expect(result).toMatchObject({ state: 'valid', value: Date.UTC(2024, 2, 10, 22, 40) });
    expect(result.state === 'valid' && result.note).toMatch(/yesterday/);
    expect(read('15:00').state === 'valid' && read('15:00')).not.toHaveProperty('note', expect.anything());
  });

  it('reads a date and time', () => {
    expect(ms('2024-03-09 08:00')).toBe(Date.UTC(2024, 2, 9, 7));
    expect(ms('2024-03-09T08:00:30')).toBe(Date.UTC(2024, 2, 9, 7, 0, 30));
  });

  it('explains a time the clocks skipped or repeated', () => {
    const afterSpring = Date.UTC(2024, 2, 31, 12);
    const skipped = read('02:30', afterSpring);
    expect(skipped).toMatchObject({ state: 'valid', value: Date.UTC(2024, 2, 31, 1, 30) });
    expect(skipped.state === 'valid' && skipped.note).toMatch(/skipped/);
    const repeated = read('2024-10-27 02:30', Date.UTC(2024, 9, 28));
    expect(repeated).toMatchObject({ state: 'valid', value: Date.UTC(2024, 9, 27, 0, 30) });
    expect(repeated.state === 'valid' && repeated.note).toMatch(/twice/);
  });

  it('treats unfinished input as incomplete', () => {
    expect(ms('')).toBe('empty');
    expect(ms('14')).toBe('incomplete');
    expect(ms('14:')).toBe('incomplete');
    expect(ms('14:3')).toBe('incomplete');
    expect(ms('2024-03')).toBe('incomplete');
    expect(ms('2024-03-09')).toBe('incomplete');
    expect(ms('2024-03-09 08:')).toBe('incomplete');
  });

  it('rejects impossible times and dates', () => {
    expect(ms('25:00')).toBe('invalid');
    expect(ms('14:60')).toBe('invalid');
    expect(ms('2024-02-30 08:00')).toBe('invalid');
    expect(ms('noon')).toBe('invalid');
  });
});

describe('estimate from the start time', () => {
  it('estimates from the average rate so far', () => {
    // 25 of 100 items in 30 minutes: 75 more take 90 minutes.
    const result = run('100', '25', started(30 * MINUTE));
    expect(result).toEqual({
      state: 'estimated',
      permille: 250,
      percent: '25%',
      rate: '50 items per hour',
      remainingMs: 90 * MINUTE,
      remaining: '1 h 30 min',
      finishMs: NOW + 90 * MINUTE,
      finish: '16:30',
      message: null,
    });
  });

  it('gives the same answer from the time elapsed', () => {
    const measuredAt = NOW - 10 * SECOND;
    const fromElapsed = run('100', '25', { kind: 'elapsed', elapsedMs: 30 * MINUTE - 10 * SECOND, measuredAt });
    expect(fromElapsed).toEqual(run('100', '25', started(30 * MINUTE)));
  });

  it('moves the finish as the clock moves without more work done', () => {
    const timing = started(30 * MINUTE);
    const later = run('100', '25', timing, { now: NOW + 30 * MINUTE });
    expect(later).toMatchObject({ rate: '25 items per hour', remaining: '3 h', finish: '18:30' });
  });

  it('rounds the percentage down', () => {
    expect(run('3', '2', started(MINUTE))).toMatchObject({ permille: 666, percent: '66.6%' });
    expect(run('1000', '999.9', started(MINUTE))).toMatchObject({ percent: '99.9%' });
    expect(run('100000', '99999', started(MINUTE))).toMatchObject({ percent: '99.9%' });
  });

  it('works in bytes, in either base', () => {
    // 1.5 GB of 4 GB in 5 minutes: 5 MB/s, 2.5 GB to go at that rate takes 500 s.
    expect(run('4', '1.5', started(5 * MINUTE), { unit: 'GB', base: 1000 })).toMatchObject({
      rate: '5 MB/s',
      remaining: '8 min 20 s',
      percent: '37.5%',
    });
    expect(run('4', '1.5', started(5 * MINUTE), { unit: 'GB', base: 1024 })).toMatchObject({
      rate: '5.12 MiB/s',
      remaining: '8 min 20 s',
    });
    expect(run('2048', '1024', started(SECOND), { unit: 'B', base: 1024 })).toMatchObject({ rate: '1 KiB/s' });
    expect(run('1', '0.5', started(HOUR), { unit: 'TB', base: 1000 })).toMatchObject({ rate: '139 MB/s' });
  });

  it('works in percent', () => {
    expect(run('100', '40', started(20 * MINUTE), { unit: 'percent' })).toMatchObject({
      rate: '2% per minute',
      remaining: '30 min',
      percent: '40%',
    });
  });

  it('gives the date when the finish is not today, across midnight', () => {
    // 15:00 local now; 10% done in 1 hour leaves 9 hours: 00:00 tomorrow.
    expect(run('10', '1', started(HOUR))).toMatchObject({ remaining: '9 h', finish: 'tomorrow 00:00' });
    expect(run('10', '1', started(10 * HOUR))).toMatchObject({ remaining: '3 d 18 h', finish: 'Thursday 14 March, 09:00' });
  });

  it('allows for a clock change before the finish', () => {
    // Saturday 30 March 23:00 UTC+1. At 02:00 on Sunday the clocks go forward to 03:00.
    const now = Date.UTC(2024, 2, 30, 22);
    const result = run('3', '1', started(HOUR, now), { now });
    expect(result).toMatchObject({
      remaining: '2 h',
      finishMs: Date.UTC(2024, 2, 31, 0),
      finish: 'tomorrow 01:00',
      message: null,
    });
    const overChange = run('4', '1', started(HOUR, now), { now });
    expect(overChange).toMatchObject({
      remaining: '3 h',
      finish: 'tomorrow 03:00',
      message: 'The clocks change before then; the finish time allows for it.',
    });
  });

  it('uses the zone it is given', () => {
    expect(run('100', '25', started(30 * MINUTE), { zone: newYork })).toMatchObject({ finish: '10:30' });
    expect(run('100', '25', started(30 * MINUTE), { zone: utc })).toMatchObject({ finish: '15:30' });
  });
});

describe('estimate from a known rate', () => {
  it('estimates from the rate given', () => {
    expect(run('100', '40', { kind: 'rate', amount: number('2'), period: 'minute' })).toMatchObject({
      rate: '2 items per minute',
      remaining: '30 min',
      finish: '15:30',
      percent: '40%',
    });
    expect(run('10', '2', { kind: 'rate', amount: number('100'), period: 'second' }, { unit: 'GB' })).toMatchObject({
      rate: '100 GB/s',
      remaining: '1 s',
    });
    expect(run('600', '0', { kind: 'rate', amount: number('120'), period: 'hour' })).toMatchObject({
      rate: '2 items per minute',
      remaining: '5 h',
      percent: '0%',
    });
  });

  it('never finishes at a rate of 0', () => {
    expect(run('100', '40', { kind: 'rate', amount: number('0'), period: 'second' })).toMatchObject({
      remaining: null,
      finish: null,
      message: 'At a rate of 0, the job never finishes.',
    });
  });

  it('rejects a negative rate', () => {
    expect(run('100', '40', { kind: 'rate', amount: number('-1'), period: 'second' })).toEqual({
      state: 'invalid',
      error: 'The rate cannot be negative.',
    });
  });
});

describe('estimate edge cases', () => {
  it('has no estimate when nothing is done yet', () => {
    expect(run('100', '0', started(MINUTE))).toMatchObject({
      percent: '0%',
      rate: null,
      finish: null,
      message: 'Nothing is done yet, so there is no rate to estimate from.',
    });
  });

  it('is finished when everything is done', () => {
    expect(run('100', '100', started(MINUTE))).toMatchObject({
      permille: 1000,
      percent: '100%',
      rate: '1.67 items per second',
      remaining: '0 s',
      finish: null,
      message: 'The job is finished.',
    });
  });

  it('rejects more done than the total', () => {
    expect(run('100', '100.5', started(MINUTE))).toEqual({
      state: 'invalid',
      error: 'More is done than the total. Check both amounts.',
    });
  });

  it('rejects a total of 0', () => {
    expect(run('0', '0', started(MINUTE))).toEqual({ state: 'invalid', error: 'The total must be more than 0.' });
  });

  it('has no estimate when no time has passed', () => {
    expect(run('100', '5', started(0))).toMatchObject({
      rate: null,
      message: 'No time has passed yet, so there is no rate to estimate from.',
    });
    expect(run('100', '5', { kind: 'elapsed', elapsedMs: 0, measuredAt: NOW - MINUTE })).toMatchObject({
      rate: null,
      message: 'No time has passed yet, so there is no rate to estimate from.',
    });
  });

  it('rejects a start in the future', () => {
    expect(run('100', '5', started(-MINUTE))).toEqual({ state: 'invalid', error: 'The start time is in the future.' });
  });

  it('handles very large numbers', () => {
    const huge = '1' + '0'.repeat(40);
    const almost = '9' + '0'.repeat(39);
    expect(run(huge, almost, started(MINUTE))).toMatchObject({ percent: '90%', remaining: '7 s' });
    // Exact subtraction keeps a remainder that floating point would lose.
    expect(run('10000000000000000000001', '10000000000000000000000', started(HOUR))).toMatchObject({
      percent: '99.9%',
      remaining: '1 s',
    });
  });

  it('says when the finish is past the year 9999', () => {
    expect(run('1000000000', '1', started(HOUR))).toMatchObject({
      remaining: 'about 114,079 years',
      finish: null,
      finishMs: null,
      message: 'The job would finish after the year 9999.',
    });
    expect(run('1' + '0'.repeat(400), '1', started(HOUR))).toEqual({
      state: 'invalid',
      error: 'The numbers are too large to work with.',
    });
  });
});

describe('switching between elapsed time and start time', () => {
  it('writes a start time that reads back the same', () => {
    const start = NOW - 90 * MINUTE;
    expect(formatStartInput(start, NOW, europe)).toBe('13:30:00');
    expect(readStartTime(formatStartInput(start, NOW, europe), NOW, europe)).toMatchObject({ value: start });
    const earlier = NOW - 30 * HOUR;
    expect(formatStartInput(earlier, NOW, europe)).toBe('2024-03-09 09:00:00');
    expect(readStartTime(formatStartInput(earlier, NOW, europe), NOW, europe)).toMatchObject({ value: earlier });
  });

  it('writes an elapsed time that reads back the same, in whole seconds', () => {
    expect(formatElapsedInput(90 * MINUTE + 5 * SECOND + 600)).toBe('1:30:05');
    expect(formatElapsedInput(100 * HOUR)).toBe('100:00:00');
    expect(readDuration(formatElapsedInput(90 * MINUTE + 5 * SECOND))).toEqual({
      state: 'valid',
      value: 90 * MINUTE + 5 * SECOND,
    });
  });
});
