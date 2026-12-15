import { fixedZone, formatOffset, fromZoned, type TimeZone, toZoned } from './zone';

/** A zone like central Europe's in 2024: UTC+1, and UTC+2 from 31 March to 27 October, changing at 01:00 UTC. */
const SPRING = Date.UTC(2024, 2, 31, 1);
const AUTUMN = Date.UTC(2024, 9, 27, 1);
const europe: TimeZone = {
  name: 'Europe/Test',
  offsetAt: (ms) => (ms >= SPRING && ms < AUTUMN ? 7200 : 3600),
};

describe('formatOffset', () => {
  it('writes offsets east and west, with seconds only when needed', () => {
    expect(formatOffset(3600)).toBe('+01:00');
    expect(formatOffset(-(5 * 3600 + 30 * 60))).toBe('-05:30');
    expect(formatOffset(-(7 * 3600 + 52 * 60 + 58), '')).toBe('-075258');
    expect(fixedZone(0).name).toBe('UTC+00:00');
  });
});

describe('toZoned', () => {
  it('shows the clock time and offset at an instant', () => {
    expect(toZoned(Date.UTC(2024, 6, 1, 12), europe)).toMatchObject({ year: 2024, month: 7, day: 1, hour: 14, offset: 7200 });
  });
});

describe('fromZoned', () => {
  const wall = (month: number, day: number, hour: number, minute = 0) => Date.UTC(2024, month - 1, day, hour, minute);

  it('turns a local time into an instant', () => {
    expect(fromZoned(wall(3, 10, 15), europe)).toEqual({ ms: wall(3, 10, 14) });
    expect(fromZoned(wall(7, 1, 14), europe)).toEqual({ ms: wall(7, 1, 12) });
  });

  it('reads a time the clocks skipped with the offset from before', () => {
    // At 02:00 local time on 31 March the clocks went to 03:00.
    expect(fromZoned(wall(3, 31, 2, 30), europe)).toEqual({ ms: wall(3, 31, 1, 30), adjustment: 'skipped' });
    expect(fromZoned(wall(3, 31, 3), europe)).toEqual({ ms: wall(3, 31, 1) });
  });

  it('takes the first of a time that happened twice', () => {
    // At 03:00 local time on 27 October the clocks went back to 02:00.
    expect(fromZoned(wall(10, 27, 2, 30), europe)).toEqual({ ms: wall(10, 27, 0, 30), adjustment: 'repeated' });
    expect(fromZoned(wall(10, 27, 3), europe)).toEqual({ ms: wall(10, 27, 2) });
  });
});
