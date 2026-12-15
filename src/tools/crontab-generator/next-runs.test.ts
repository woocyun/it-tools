import { fixedZone, type TimeZone, utc } from '@/date/zone';

import { parseCron } from './cron';
import { nextRuns, runsAt } from './next-runs';

/** A zone like central Europe's in 2024: UTC+1, and UTC+2 from 31 March to 27 October, changing at 01:00 UTC. */
const SPRING = Date.UTC(2024, 2, 31, 1);
const AUTUMN = Date.UTC(2024, 9, 27, 1);
const europe: TimeZone = {
  name: 'Europe/Test',
  offsetAt: (ms) => (ms >= SPRING && ms < AUTUMN ? 7200 : 3600),
};

const scheduleOf = (input: string) => {
  const result = parseCron(input);
  if (result.state !== 'valid') throw new Error(`${input}: ${result.state}`);
  return result.schedule;
};

/** The next runs as ISO 8601 instants in UTC. */
const runs = (input: string, after: string, zone: TimeZone = utc, count = 5) => {
  const result = nextRuns(scheduleOf(input), Date.parse(after), zone, count);
  return result.never ? result.reason : result.runs.map((run) => new Date(run.ms).toISOString().slice(0, 16));
};

describe('nextRuns', () => {
  it('lists the next runs after an instant', () => {
    // 2024-03-08 was a Friday.
    expect(runs('30 9 * * 1-5', '2024-03-08T10:00:00Z')).toEqual([
      '2024-03-11T09:30',
      '2024-03-12T09:30',
      '2024-03-13T09:30',
      '2024-03-14T09:30',
      '2024-03-15T09:30',
    ]);
    expect(runs('*/15 * * * *', '2024-03-08T23:50:00Z', utc, 3)).toEqual([
      '2024-03-09T00:00',
      '2024-03-09T00:15',
      '2024-03-09T00:30',
    ]);
  });

  it('leaves out a run at the instant itself', () => {
    expect(runs('30 9 * * *', '2024-03-08T09:30:00Z', utc, 1)).toEqual(['2024-03-09T09:30']);
    expect(runs('30 9 * * *', '2024-03-08T09:29:59Z', utc, 1)).toEqual(['2024-03-08T09:30']);
  });

  it('uses the local time of the zone', () => {
    expect(runs('0 9 * * *', '2024-03-08T12:00:00Z', fixedZone(5 * 3600 + 45 * 60), 2)).toEqual([
      '2024-03-09T03:15',
      '2024-03-10T03:15',
    ]);
    // 23:00 on Friday in New York is already Saturday in UTC.
    expect(runs('0 23 * * fri', '2024-03-08T00:00:00Z', fixedZone(-5 * 3600), 2)).toEqual([
      '2024-03-09T04:00',
      '2024-03-16T04:00',
    ]);
  });

  it('skips days that a month does not have', () => {
    expect(runs('0 0 31 * *', '2024-01-31T12:00:00Z')).toEqual([
      '2024-03-31T00:00',
      '2024-05-31T00:00',
      '2024-07-31T00:00',
      '2024-08-31T00:00',
      '2024-10-31T00:00',
    ]);
  });

  it('finds 29 February in leap years only', () => {
    expect(runs('0 0 29 2 *', '2025-01-01T00:00:00Z', utc, 3)).toEqual([
      '2028-02-29T00:00',
      '2032-02-29T00:00',
      '2036-02-29T00:00',
    ]);
    // 2100 is not a leap year.
    expect(runs('0 0 29 2 *', '2097-01-01T00:00:00Z', utc, 1)).toEqual(['2104-02-29T00:00']);
    // 29 February that is also a Sunday, because the day-of-week field starts with *.
    expect(runs('0 0 29 2 */7', '2025-01-01T00:00:00Z', utc, 2)).toEqual(['2032-02-29T00:00', '2060-02-29T00:00']);
  });

  it('says when a schedule never runs', () => {
    expect(runs('0 0 30 2 *', '2024-01-01T00:00:00Z')).toBe('This schedule never runs: February never has a 30th day.');
    expect(runs('0 0 31 4,jun *', '2024-01-01T00:00:00Z')).toBe(
      'This schedule never runs: April and June never have a 31st day.',
    );
    expect(runs('0 0 30,31 2 *', '2024-01-01T00:00:00Z')).toBe('This schedule never runs: February never has a 30th day.');
  });

  it('runs on days matching either the day of the month or the day of the week', () => {
    // 2024-04-25 was a Thursday; 1 May a Wednesday.
    expect(runs('0 0 1 * mon', '2024-04-25T00:00:00Z')).toEqual([
      '2024-04-29T00:00',
      '2024-05-01T00:00',
      '2024-05-06T00:00',
      '2024-05-13T00:00',
      '2024-05-20T00:00',
    ]);
  });

  it('needs both when either field starts with *', () => {
    // Odd days of the month that are Mondays.
    expect(runs('0 0 */2 * mon', '2024-04-25T00:00:00Z', utc, 3)).toEqual([
      '2024-04-29T00:00',
      '2024-05-13T00:00',
      '2024-05-27T00:00',
    ]);
  });

  it('counts both 0 and 7 as Sunday', () => {
    expect(runs('0 0 * * 7', '2024-03-08T00:00:00Z', utc, 2)).toEqual(runs('0 0 * * 0', '2024-03-08T00:00:00Z', utc, 2));
    expect(runs('0 0 * * 7', '2024-03-08T00:00:00Z', utc, 1)).toEqual(['2024-03-10T00:00']);
  });

  describe('daylight saving', () => {
    // On 31 March 2024 the clocks went from 02:00 to 03:00; on 27 October from 03:00 back to 02:00.

    it('runs a fixed time the clocks skip at the moment they go forward', () => {
      const result = nextRuns(scheduleOf('30 2 * * *'), Date.UTC(2024, 2, 30, 12), europe, 2);
      expect(result).toEqual({
        never: false,
        runs: [
          { ms: SPRING, adjustment: 'skipped' },
          { ms: Date.UTC(2024, 3, 1, 0, 30) },
        ],
      });
    });

    it('runs several fixed times the clocks skip once', () => {
      expect(runs('0,30 2 * * *', '2024-03-30T12:00:00Z', europe, 3)).toEqual([
        '2024-03-31T01:00',
        '2024-04-01T00:00',
        '2024-04-01T00:30',
      ]);
    });

    it('does not run a wildcard job for the skipped hour', () => {
      expect(runs('*/30 2 * * *', '2024-03-30T12:00:00Z', europe, 2)).toEqual(['2024-04-01T00:00', '2024-04-01T00:30']);
      expect(runs('0 * * * *', '2024-03-31T00:00:00Z', europe, 3)).toEqual([
        // 03:00 local, the moment the clocks went forward, then 04:00 and 05:00.
        '2024-03-31T01:00',
        '2024-03-31T02:00',
        '2024-03-31T03:00',
      ]);
    });

    it('runs a fixed time that happens twice the first time only', () => {
      const result = nextRuns(scheduleOf('30 2 * * *'), Date.UTC(2024, 9, 26, 12), europe, 2);
      expect(result).toEqual({
        never: false,
        runs: [
          { ms: Date.UTC(2024, 9, 27, 0, 30), adjustment: 'first' },
          { ms: Date.UTC(2024, 9, 28, 1, 30) },
        ],
      });
    });

    it('runs a wildcard job both times', () => {
      expect(nextRuns(scheduleOf('*/30 2 * * *'), Date.UTC(2024, 9, 26, 12), europe, 4)).toEqual({
        never: false,
        runs: [
          { ms: Date.UTC(2024, 9, 27, 0, 0), adjustment: 'both' },
          { ms: Date.UTC(2024, 9, 27, 0, 30), adjustment: 'both' },
          { ms: Date.UTC(2024, 9, 27, 1, 0), adjustment: 'both' },
          { ms: Date.UTC(2024, 9, 27, 1, 30), adjustment: 'both' },
        ],
      });
      expect(runs('0 * * * *', '2024-10-26T23:30:00Z', europe, 4)).toEqual([
        // 02:00 local twice, then 03:00 and 04:00.
        '2024-10-27T00:00',
        '2024-10-27T01:00',
        '2024-10-27T02:00',
        '2024-10-27T03:00',
      ]);
    });
  });
});

describe('runsAt', () => {
  const wall = (month: number, day: number, hour: number, minute = 0) => Date.UTC(2024, month - 1, day, hour, minute);

  it('turns a local time into an instant', () => {
    expect(runsAt(wall(7, 1, 14), europe, false)).toEqual([{ ms: wall(7, 1, 12) }]);
  });

  it('finds the moment of a change that is not on the hour', () => {
    // A zone that moves its clocks forward by 30 minutes at 02:00 local time.
    const change = Date.UTC(2024, 9, 6, 15, 30);
    const zone: TimeZone = { name: 'Test', offsetAt: (ms) => (ms >= change ? 11 * 3600 : 10.5 * 3600) };
    expect(runsAt(wall(10, 7, 2, 15), zone, false)).toEqual([{ ms: change, adjustment: 'skipped' }]);
    expect(runsAt(wall(10, 7, 2, 15), zone, true)).toEqual([]);
  });
});
