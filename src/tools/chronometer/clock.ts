import { type Clock, sleepAwareClock } from './stopwatch';

const performanceNow: Clock | null =
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? () => performance.now() : null;

/** Whether the stopwatch has a monotonic clock. Without one it falls back to the wall clock, which can be set. */
export const hasMonotonicClock = performanceNow !== null;

let shared: Clock | null = null;

/** The stopwatch's clock, in milliseconds. Shared, so that every reading is on the same scale. */
export function readClock(): number {
  shared ??= performanceNow ? sleepAwareClock(performanceNow, Date.now) : Date.now;
  return shared();
}
