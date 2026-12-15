import {
  currentLap,
  elapsed,
  isRunning,
  lap,
  lapRows,
  lapsText,
  NEW_STOPWATCH,
  pause,
  sleepAwareClock,
  start,
  type Stopwatch,
} from './stopwatch';

/** Applies actions at the given clock readings. */
function run(...steps: [action: typeof start, at: number][]): Stopwatch {
  return steps.reduce((watch, [action, at]) => action(watch, at), NEW_STOPWATCH);
}

describe('stopwatch', () => {
  it('starts at zero and stopped', () => {
    expect(isRunning(NEW_STOPWATCH)).toBe(false);
    expect(elapsed(NEW_STOPWATCH, 12_345)).toBe(0);
  });

  it('measures from the start reading, not from ticks', () => {
    const watch = start(NEW_STOPWATCH, 1_000);
    expect(isRunning(watch)).toBe(true);
    expect(elapsed(watch, 1_000)).toBe(0);
    expect(elapsed(watch, 61_000)).toBe(60_000);
  });

  it('counts a reading from before the start as no time', () => {
    expect(elapsed(start(NEW_STOPWATCH, 1_000), 900)).toBe(0);
  });

  it('holds the time while paused', () => {
    const watch = run([start, 1_000], [pause, 4_500]);
    expect(isRunning(watch)).toBe(false);
    expect(elapsed(watch, 4_500)).toBe(3_500);
    expect(elapsed(watch, 99_000)).toBe(3_500);
  });

  it('adds the time of each run after resuming', () => {
    const watch = run([start, 1_000], [pause, 4_500], [start, 10_000], [pause, 12_000], [start, 20_000]);
    expect(elapsed(watch, 20_000)).toBe(5_500);
    expect(elapsed(watch, 21_250)).toBe(6_750);
  });

  it('ignores start while running and pause or lap while stopped', () => {
    const running = start(NEW_STOPWATCH, 1_000);
    expect(start(running, 5_000)).toBe(running);
    const paused = pause(running, 2_000);
    expect(pause(paused, 3_000)).toBe(paused);
    expect(lap(paused, 3_000)).toBe(paused);
    expect(lap(NEW_STOPWATCH, 3_000)).toBe(NEW_STOPWATCH);
  });

  it('records the total at each lap, across pauses', () => {
    const watch = run([start, 0], [lap, 10_000], [pause, 15_000], [start, 100_000], [lap, 105_000]);
    expect(watch.splits).toEqual([10_000, 20_000]);
    expect(currentLap(watch, 107_500)).toBe(2_500);
  });

  it('measures very long runs', () => {
    const tenDays = 10 * 24 * 3_600_000;
    const watch = run([start, 5], [lap, tenDays + 5]);
    expect(elapsed(watch, tenDays + 5)).toBe(tenDays);
    expect(lapRows(watch.splits)[0].totalMs).toBe(tenDays);
  });
});

describe('lapRows', () => {
  it('gives each lap and the running total, from the totals as shown', () => {
    expect(lapRows([1_234.9, 3_000.4])).toEqual([
      { number: 1, lapMs: 1_230, totalMs: 1_230, mark: null },
      { number: 2, lapMs: 1_770, totalMs: 3_000, mark: null },
    ]);
  });

  it('marks the fastest and slowest from three laps on', () => {
    expect(lapRows([10_000, 18_000, 30_000]).map((row) => row.mark)).toEqual([null, 'fastest', 'slowest']);
    expect(lapRows([10_000, 18_000]).map((row) => row.mark)).toEqual([null, null]);
  });

  it('marks every lap that ties', () => {
    expect(lapRows([5_000, 10_000, 17_000, 22_000]).map((row) => row.mark)).toEqual([
      'fastest',
      'fastest',
      'slowest',
      'fastest',
    ]);
  });

  it('compares laps as shown, to the hundredth', () => {
    // Measured, the laps are 5.004, 5.005 and 4.999 s, but as shown each is 5.00.
    expect(lapRows([5_004, 10_009, 15_008]).map((row) => row.mark)).toEqual([null, null, null]);
  });

  it('marks nothing when every lap is the same', () => {
    expect(lapRows([1_000, 2_000, 3_000]).map((row) => row.mark)).toEqual([null, null, null]);
  });

  it('is empty without laps', () => {
    expect(lapRows([])).toEqual([]);
  });
});

describe('lapsText', () => {
  it('writes one lap per line, oldest first', () => {
    expect(lapsText(lapRows([65_420, 125_000, 130_010]))).toBe(
      [
        'Lap 1  0:01:05.42  total 0:01:05.42  slowest',
        'Lap 2  0:00:59.58  total 0:02:05.00',
        'Lap 3  0:00:05.01  total 0:02:10.01  fastest',
      ].join('\n'),
    );
  });
});

describe('sleepAwareClock', () => {
  function clocks() {
    const time = { monotonic: 500, wall: 1_700_000_000_000 };
    const clock = sleepAwareClock(
      () => time.monotonic,
      () => time.wall,
    );
    return { time, clock };
  }

  it('follows the monotonic clock while awake', () => {
    const { time, clock } = clocks();
    expect(clock()).toBe(500);
    time.monotonic += 60_000;
    time.wall += 60_200; // a small drift is not sleep
    expect(clock()).toBe(60_500);
  });

  it('adds time the phone slept', () => {
    const { time, clock } = clocks();
    const before = clock();
    time.monotonic += 1_000;
    time.wall += 1_000 + 300_000; // five minutes asleep
    expect(clock() - before).toBe(301_000);
    time.monotonic += 2_000;
    time.wall += 2_000;
    expect(clock() - before).toBe(303_000);
  });

  it('never goes back when the wall clock is set back', () => {
    const { time, clock } = clocks();
    const before = clock();
    time.monotonic += 1_000;
    time.wall -= 3_600_000;
    expect(clock() - before).toBe(1_000);
  });
});
