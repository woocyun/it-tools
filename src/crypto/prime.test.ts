/// <reference types="node" />

import { createHash } from 'node:crypto';

import {
  CancelledError,
  generatePrime,
  isProbablePrime,
  millerRabin,
  millerRabinRounds,
  passesTrialDivision,
  SMALL_PRIMES,
} from './prime';
import type { RandomBytes } from './random';

/** A repeatable random source for tests: SHA-256 of a seed and a counter. */
function seeded(seed: string): RandomBytes {
  let counter = 0;
  let pool: Buffer = Buffer.alloc(0);
  return (count) => {
    while (pool.length < count) {
      pool = Buffer.concat([pool, createHash('sha256').update(`${seed}:${counter++}`).digest()]);
    }
    const bytes = Uint8Array.from(pool.subarray(0, count));
    pool = pool.subarray(count);
    return bytes;
  };
}

const noPause = {
  pause: async () => {},
  isCancelled: () => false,
};

describe('SMALL_PRIMES', () => {
  it('lists the odd primes below 2048', () => {
    expect(SMALL_PRIMES.slice(0, 6)).toEqual([3, 5, 7, 11, 13, 17]);
    expect(SMALL_PRIMES[SMALL_PRIMES.length - 1]).toBe(2039);
    // 309 primes below 2048, less the even prime 2.
    expect(SMALL_PRIMES).toHaveLength(308);
  });
});

describe('passesTrialDivision', () => {
  it('rejects multiples of small primes and accepts the primes themselves', () => {
    expect(passesTrialDivision(3n * 1000003n)).toBe(false);
    expect(passesTrialDivision(2039n * 2029n)).toBe(false);
    expect(passesTrialDivision(2039n)).toBe(true);
    expect(passesTrialDivision(1000003n)).toBe(true);
  });
});

describe('isProbablePrime', () => {
  const random = seeded('isProbablePrime');

  it('agrees with a sieve below 20000', () => {
    const limit = 20000;
    const composite = new Uint8Array(limit);
    for (let n = 2; n < limit; n++) {
      if (!composite[n]) for (let m = n * n; m < limit; m += n) composite[m] = 1;
      expect(isProbablePrime(BigInt(n), random)).toBe(!composite[n]);
    }
    expect(isProbablePrime(0n, random)).toBe(false);
    expect(isProbablePrime(1n, random)).toBe(false);
  });

  it('knows large primes', () => {
    expect(isProbablePrime((1n << 127n) - 1n, random)).toBe(true);
    expect(isProbablePrime((1n << 521n) - 1n, random)).toBe(true);
    // 2^255 - 19, the Curve25519 field prime.
    expect(isProbablePrime((1n << 255n) - 19n, random)).toBe(true);
  });

  it('rejects large composites, including Carmichael numbers and strong pseudoprimes', () => {
    expect(isProbablePrime(((1n << 127n) - 1n) * ((1n << 61n) - 1n), random)).toBe(false);
    // 2221 * 4441 * 6661, a Carmichael number with no factor below 2048: it fools the Fermat test for every base.
    expect(isProbablePrime(65700513721n, random)).toBe(false);
    // A strong pseudoprime to bases 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31 and 37 (Arnault's 3317044064679887385961981).
    expect(isProbablePrime(3317044064679887385961981n, random)).toBe(false);
    // (2^89 - 1)^2: a prime square.
    expect(isProbablePrime(((1n << 89n) - 1n) ** 2n, random)).toBe(false);
  });

  it('catches strong pseudoprimes to base 2 with random bases', () => {
    // The first strong pseudoprimes to base 2 that have no factor below 2048, tested by Miller-Rabin alone.
    for (const n of [6952037n, 7306261n, 8725753n, 9863461n, 10425511n, 10610063n]) {
      expect(millerRabin(n, 64, random)).toBe(false);
    }
  });
});

describe('millerRabinRounds', () => {
  it('uses more rounds for smaller candidates', () => {
    expect(millerRabinRounds(2048)).toBe(5);
    expect(millerRabinRounds(1536)).toBe(6);
    expect(millerRabinRounds(1024)).toBe(8);
    expect(millerRabinRounds(256)).toBe(64);
  });
});

describe('generatePrime', () => {
  it('returns a prime of exactly the size, with the top two bits set', async () => {
    const random = seeded('generatePrime');
    for (const bits of [64, 256, 512]) {
      const prime = await generatePrime(bits, { randomBytes: random, ...noPause });
      expect(prime.toString(2)).toMatch(new RegExp(`^11[01]{${bits - 3}}1$`));
      expect(isProbablePrime(prime, random)).toBe(true);
    }
  });

  it('is repeatable with the same random source', async () => {
    const first = await generatePrime(256, { randomBytes: seeded('same'), ...noPause });
    const second = await generatePrime(256, { randomBytes: seeded('same'), ...noPause });
    expect(first).toBe(second);
  });

  it('skips primes the caller rejects', async () => {
    const random = seeded('accept');
    const prime = await generatePrime(128, { randomBytes: random, ...noPause }, (candidate) => candidate % 4n === 3n);
    expect(prime % 4n).toBe(3n);
  });

  it('pauses after each slow test and reports it', async () => {
    let pauses = 0;
    let candidates = 0;
    await generatePrime(256, {
      randomBytes: seeded('pauses'),
      pause: async () => {
        pauses++;
      },
      isCancelled: () => false,
      onCandidate: () => candidates++,
    });
    expect(candidates).toBeGreaterThan(0);
    expect(pauses).toBe(candidates);
  });

  it('stops with CancelledError once cancelled', async () => {
    let cancelled = false;
    const search = generatePrime(1024, {
      randomBytes: seeded('cancel'),
      pause: async () => {
        cancelled = true;
      },
      isCancelled: () => cancelled,
    });
    await expect(search).rejects.toBeInstanceOf(CancelledError);
  });

  it('rejects a size that is too small', async () => {
    await expect(generatePrime(8, { randomBytes: seeded('small'), ...noPause })).rejects.toThrow('Invalid prime size');
  });
});
