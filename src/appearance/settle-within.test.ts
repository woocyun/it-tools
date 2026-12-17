import { settleWithin } from './settle-within';

describe('settleWithin', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  async function settled(promise: Promise<void>): Promise<boolean> {
    let done = false;
    void promise.then(() => {
      done = true;
    });
    // Let pending promise callbacks run.
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    return done;
  }

  it('resolves as soon as the task resolves', async () => {
    expect(await settled(settleWithin(Promise.resolve('value'), 1000))).toBe(true);
  });

  it('resolves, not rejects, when the task fails', async () => {
    expect(await settled(settleWithin(Promise.reject(new Error('read failed')), 1000))).toBe(true);
  });

  it('resolves after the time limit when the task never settles', async () => {
    const waiting = settleWithin(new Promise(() => {}), 1000);
    jest.advanceTimersByTime(999);
    expect(await settled(waiting)).toBe(false);
    jest.advanceTimersByTime(1);
    expect(await settled(waiting)).toBe(true);
  });
});
