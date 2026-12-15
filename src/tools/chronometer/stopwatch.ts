import { formatStopwatch, stopwatchHundredths as toHundredths } from '@/date/format';

/** Reads a clock in milliseconds. Only differences between readings matter. */
export type Clock = () => number;

/**
 * A stopwatch as plain data. It stores clock readings rather than counting ticks, so the time stays right however
 * rarely it is looked at.
 */
export type Stopwatch = {
  /** The clock reading when the current run began, or null while stopped. */
  runningSince: number | null;
  /** Time measured in earlier runs, before the last pause. */
  banked: number;
  /** The total time at each lap, oldest first. */
  splits: readonly number[];
};

export const NEW_STOPWATCH: Stopwatch = { runningSince: null, banked: 0, splits: [] };

export function isRunning(watch: Stopwatch): boolean {
  return watch.runningSince !== null;
}

/** The time measured so far, at clock reading `now`. */
export function elapsed(watch: Stopwatch, now: number): number {
  if (watch.runningSince === null) return watch.banked;
  // A reading taken before the run began, as a render can use, counts as no time.
  return watch.banked + Math.max(0, now - watch.runningSince);
}

/** Starts, or resumes after a pause. */
export function start(watch: Stopwatch, now: number): Stopwatch {
  return isRunning(watch) ? watch : { ...watch, runningSince: now };
}

export function pause(watch: Stopwatch, now: number): Stopwatch {
  return isRunning(watch) ? { ...watch, runningSince: null, banked: elapsed(watch, now) } : watch;
}

/** Marks the end of a lap. Only while running. */
export function lap(watch: Stopwatch, now: number): Stopwatch {
  return isRunning(watch) ? { ...watch, splits: [...watch.splits, elapsed(watch, now)] } : watch;
}

export type LapRow = {
  /** 1 for the first lap. */
  number: number;
  /** The lap's own time, in milliseconds of whole hundredths. */
  lapMs: number;
  /** The total time at the end of the lap, in milliseconds of whole hundredths. */
  totalMs: number;
  mark: 'fastest' | 'slowest' | null;
};

/** At least this many laps before the fastest and slowest are marked. */
export const MARK_FROM_LAPS = 3;

/**
 * The laps, oldest first. Lap times are taken between the totals as shown, in whole hundredths, so the laps add up to
 * the total exactly. Once there are three laps, the fastest and slowest are marked (every lap that ties), unless all
 * the laps are the same.
 */
export function lapRows(splits: readonly number[]): LapRow[] {
  const totals = splits.map(toHundredths);
  const laps = totals.map((total, index) => total - (index > 0 ? totals[index - 1] : 0));
  const fastest = Math.min(...laps);
  const slowest = Math.max(...laps);
  const marked = laps.length >= MARK_FROM_LAPS && fastest !== slowest;
  return laps.map((hundredths, index) => ({
    number: index + 1,
    lapMs: hundredths * 10,
    totalMs: totals[index] * 10,
    mark: !marked ? null : hundredths === fastest ? 'fastest' : hundredths === slowest ? 'slowest' : null,
  }));
}

/** The current lap's time: the time since the last lap, as shown. */
export function currentLap(watch: Stopwatch, now: number): number {
  const last = watch.splits.length > 0 ? toHundredths(watch.splits[watch.splits.length - 1]) : 0;
  return (toHundredths(elapsed(watch, now)) - last) * 10;
}

/** The laps as text to copy, one per line, oldest first. */
export function lapsText(rows: readonly LapRow[]): string {
  return rows
    .map((row) => {
      const mark = row.mark ? `  ${row.mark}` : '';
      return `Lap ${row.number}  ${formatStopwatch(row.lapMs)}  total ${formatStopwatch(row.totalMs)}${mark}`;
    })
    .join('\n');
}

/** Wait this much longer by the wall clock than by the monotonic clock before taking it as sleep. */
const SLEEP_THRESHOLD_MS = 1000;

/**
 * A clock that never goes back and still counts time the phone spent asleep.
 *
 * `monotonic` (`performance.now()` in the app) is not moved by clock changes, but on iOS it stops while the phone
 * sleeps. `wall` (`Date.now()`) keeps going through sleep but jumps when the clock is set. Each reading compares the
 * two: when the wall clock has gone more than a second further than the monotonic one since the last reading, the
 * difference is taken as sleep and added. Setting the device clock forward is indistinguishable from sleep and is
 * counted too; setting it back is ignored.
 */
export function sleepAwareClock(monotonic: Clock, wall: Clock): Clock {
  let lastMonotonic = monotonic();
  let lastWall = wall();
  let slept = 0;
  return () => {
    const nowMonotonic = monotonic();
    const nowWall = wall();
    const gap = nowWall - lastWall - (nowMonotonic - lastMonotonic);
    if (gap > SLEEP_THRESHOLD_MS) slept += gap;
    lastMonotonic = nowMonotonic;
    lastWall = nowWall;
    return nowMonotonic + slept;
  };
}
