import { MAX_MS, MIN_MS, MS_PER_DAY } from './calendar';
import {
  formatDuration,
  formatIsoLocal,
  formatIsoUtc,
  formatNearby,
  formatReadable,
  formatRelative,
  formatStopwatch,
  groupDigits,
} from './format';
import { fixedZone, type TimeZone, utc } from './zone';

/** A zone like central Europe's in 2024: UTC+1, and UTC+2 from 31 March to 27 October, changing at 01:00 UTC. */
const SPRING = Date.UTC(2024, 2, 31, 1);
const AUTUMN = Date.UTC(2024, 9, 27, 1);
const europe: TimeZone = {
  name: 'Europe/Test',
  offsetAt: (ms) => (ms >= SPRING && ms < AUTUMN ? 7200 : 3600),
};
const newYork = fixedZone(-5 * 3600, 'America/Test');
const kathmandu = fixedZone(5 * 3600 + 45 * 60);

/** 2024-03-10T14:05:09Z, a Sunday. */
const EXAMPLE = Date.UTC(2024, 2, 10, 14, 5, 9);

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

describe('formatIsoUtc and formatIsoLocal', () => {
  it('shows an instant in UTC and in a zone', () => {
    expect(formatIsoUtc(EXAMPLE)).toBe('2024-03-10T14:05:09Z');
    expect(formatIsoLocal(EXAMPLE, europe)).toBe('2024-03-10T15:05:09+01:00');
  });

  it('shows milliseconds only when there are some', () => {
    expect(formatIsoUtc(EXAMPLE + 120)).toBe('2024-03-10T14:05:09.120Z');
    expect(formatIsoLocal(EXAMPLE + 7, newYork)).toBe('2024-03-10T09:05:09.007-05:00');
  });

  it('uses the offset in force at the instant', () => {
    expect(formatIsoLocal(Date.UTC(2024, 6, 1, 12), europe)).toBe('2024-07-01T14:00:00+02:00');
    expect(formatIsoLocal(EXAMPLE, kathmandu)).toBe('2024-03-10T19:50:09+05:45');
    expect(formatIsoLocal(EXAMPLE, fixedZone(561))).toBe('2024-03-10T14:14:30+00:09:21');
    expect(formatIsoLocal(EXAMPLE, utc)).toBe('2024-03-10T14:05:09+00:00');
  });

  it('handles dates before 1970', () => {
    expect(formatIsoUtc(Date.UTC(1969, 6, 20, 20, 17, 40))).toBe('1969-07-20T20:17:40Z');
    expect(formatIsoUtc(Date.UTC(476, 8, 4))).toBe('0476-09-04T00:00:00Z');
  });
});

describe('formatReadable', () => {
  it('shows an instant in a zone or in UTC', () => {
    expect(formatReadable(EXAMPLE, europe)).toBe('Sunday 10 March 2024, 15:05:09');
    expect(formatReadable(EXAMPLE, 'utc')).toBe('Sunday 10 March 2024, 14:05:09 UTC');
  });

  it('shows the local date when it differs from the UTC date', () => {
    const lateEvening = Date.UTC(2024, 2, 10, 23, 30);
    expect(formatReadable(lateEvening, europe)).toBe('Monday 11 March 2024, 00:30:00');
    expect(formatReadable(lateEvening, 'utc')).toBe('Sunday 10 March 2024, 23:30:00 UTC');
  });
});

describe('formatRelative', () => {
  const now = EXAMPLE;

  it('uses the largest unit that fits', () => {
    expect(formatRelative(now, now)).toBe('now');
    expect(formatRelative(now + 400, now)).toBe('now');
    expect(formatRelative(now + 1000, now)).toBe('in 1 second');
    expect(formatRelative(now - 45 * 1000, now)).toBe('45 seconds ago');
    expect(formatRelative(now - 5 * 60 * 1000, now)).toBe('5 minutes ago');
    expect(formatRelative(now + 3 * MS_PER_DAY, now)).toBe('in 3 days');
    expect(formatRelative(now + 3 * MS_PER_DAY + 3 * 3600 * 1000, now)).toBe('in 3 days');
    expect(formatRelative(now - 2 * 3600 * 1000, now)).toBe('2 hours ago');
    expect(formatRelative(now + 45 * MS_PER_DAY, now)).toBe('in 1 month');
    expect(formatRelative(now - 400 * MS_PER_DAY, now)).toBe('1 year ago');
  });

  it('moves up a unit when rounding reaches the next one', () => {
    expect(formatRelative(now + 59.6 * 60 * 1000, now)).toBe('in 1 hour');
    expect(formatRelative(now + 360 * MS_PER_DAY, now)).toBe('in 1 year');
  });

  it('groups the digits of a large number', () => {
    expect(formatRelative(MIN_MS, now)).toBe('2,023 years ago');
  });
});

describe('groupDigits', () => {
  it('puts a comma between groups of three', () => {
    expect(groupDigits(7)).toBe('7');
    expect(groupDigits(999)).toBe('999');
    expect(groupDigits(1000)).toBe('1,000');
    expect(groupDigits(1234567)).toBe('1,234,567');
  });
});

describe('formatDuration', () => {
  it('shows the two largest units', () => {
    expect(formatDuration(45 * SECOND)).toBe('45 s');
    expect(formatDuration(14 * MINUTE + 5 * SECOND)).toBe('14 min 5 s');
    expect(formatDuration(2 * HOUR + 14 * MINUTE)).toBe('2 h 14 min');
    expect(formatDuration(3 * MS_PER_DAY + 4 * HOUR)).toBe('3 d 4 h');
  });

  it('leaves out a smaller unit of zero', () => {
    expect(formatDuration(MINUTE)).toBe('1 min');
    expect(formatDuration(2 * HOUR)).toBe('2 h');
    expect(formatDuration(MS_PER_DAY)).toBe('1 d');
  });

  it('rounds up, carrying into larger units', () => {
    expect(formatDuration(1)).toBe('1 s');
    expect(formatDuration(2 * HOUR + 13 * MINUTE + 1)).toBe('2 h 14 min');
    expect(formatDuration(59 * MINUTE + 59 * SECOND + 1)).toBe('1 h');
    expect(formatDuration(23 * HOUR + 59 * MINUTE + 30 * SECOND)).toBe('1 d');
    expect(formatDuration(MS_PER_DAY + 1)).toBe('1 d 1 h');
  });

  it('shows zero and less as 0 s', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(-5 * SECOND)).toBe('0 s');
  });

  it('gives very long durations in years', () => {
    expect(formatDuration(999 * MS_PER_DAY)).toBe('999 d');
    expect(formatDuration(1000 * MS_PER_DAY)).toBe('about 3 years');
    expect(formatDuration(1e15)).toBe('about 31,689 years');
    expect(formatDuration(Infinity)).toBe('forever');
  });
});

describe('formatNearby', () => {
  const now = Date.UTC(2024, 2, 10, 14, 5, 9);

  it('shows the time alone today', () => {
    expect(formatNearby(now + 2 * HOUR, now, europe)).toBe('17:05');
    expect(formatNearby(now - 2 * HOUR, now, europe)).toBe('13:05');
  });

  it('names the day when it is tomorrow or yesterday in the zone', () => {
    // 23:30 UTC is already 00:30 on the next day in UTC+1.
    expect(formatNearby(Date.UTC(2024, 2, 10, 23, 30), now, europe)).toBe('tomorrow 00:30');
    expect(formatNearby(Date.UTC(2024, 2, 10, 23, 30), now, utc)).toBe('23:30');
    expect(formatNearby(Date.UTC(2024, 2, 9, 22, 50), now, europe)).toBe('yesterday 23:50');
  });

  it('gives the date further away, with the year when it differs', () => {
    expect(formatNearby(now + 5 * MS_PER_DAY, now, europe)).toBe('Friday 15 March, 15:05');
    expect(formatNearby(Date.UTC(2025, 0, 2, 8), now, europe)).toBe('Thursday 2 January 2025, 09:00');
  });

  it('uses the offset at the instant, across a clock change', () => {
    const beforeSpring = Date.UTC(2024, 2, 30, 12);
    expect(formatNearby(beforeSpring + 24 * HOUR, beforeSpring, europe)).toBe('tomorrow 14:00');
  });

  it('has nothing to show after the year 9999', () => {
    expect(formatNearby(MAX_MS, now, utc)).toBe('Friday 31 December 9999, 23:59');
    expect(formatNearby(MAX_MS + 1, now, utc)).toBeNull();
  });
});

describe('formatStopwatch', () => {
  it('writes h:mm:ss.cc', () => {
    expect(formatStopwatch(0)).toBe('0:00:00.00');
    expect(formatStopwatch(65_420)).toBe('0:01:05.42');
    expect(formatStopwatch(3_600_000)).toBe('1:00:00.00');
    expect(formatStopwatch(100_000_000)).toBe('27:46:40.00');
  });

  it('rounds down to the hundredth', () => {
    expect(formatStopwatch(9.999)).toBe('0:00:00.00');
    expect(formatStopwatch(19.9)).toBe('0:00:00.01');
    expect(formatStopwatch(59_999.999)).toBe('0:00:59.99');
    expect(formatStopwatch(3_599_999)).toBe('0:59:59.99');
  });

  it('does not lose a hundredth to floating point', () => {
    expect(formatStopwatch(100 + 200)).toBe('0:00:00.30');
    expect(formatStopwatch((0.1 + 0.2) * 1000)).toBe('0:00:00.30');
    expect(formatStopwatch(1000.3 - 0.3)).toBe('0:00:01.00');
  });

  it('shows very long times without capping the hours', () => {
    expect(formatStopwatch(1000 * 3_600_000 + 1_234)).toBe('1000:00:01.23');
    const year = 365.25 * 24 * 3_600_000;
    expect(formatStopwatch(100 * year)).toBe('876600:00:00.00');
  });

  it('counts negative and non-finite times as zero', () => {
    expect(formatStopwatch(-5)).toBe('0:00:00.00');
    expect(formatStopwatch(Number.NaN)).toBe('0:00:00.00');
    expect(formatStopwatch(Number.POSITIVE_INFINITY)).toBe('0:00:00.00');
  });
});
