describe('loading bcryptjs', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('puts setImmediate back afterwards', () => {
    const before = globalThis.setImmediate;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./bcryptjs');
    });
    expect(globalThis.setImmediate).toBe(before);
  });

  it('schedules the slices of a hash with setTimeout, not setImmediate', async () => {
    // Fake setTimeout before bcryptjs loads, so it keeps the fake one; setImmediate stays real.
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    let hashPassword: typeof import('./bcrypt').hashPassword = async () => '';
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      ({ hashPassword } = require('./bcrypt'));
    });
    let done = false;
    const hashing = hashPassword('x', 4, (count) => new Uint8Array(count)).then((hash) => {
      done = true;
      return hash;
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(done).toBe(false);
    jest.runAllTimers();
    await expect(hashing).resolves.toMatch(/^\$2b\$04\$/);
  });
});
