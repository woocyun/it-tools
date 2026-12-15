import { bitLength, modPow, randomBetween, randomBits } from './bigint';
import type { RandomBytes } from './random';

/** Odd primes below this are used for trial division before the slow Miller-Rabin test. */
const TRIAL_LIMIT = 2048;

function oddPrimesBelow(limit: number): number[] {
  const composite = new Uint8Array(limit);
  const primes: number[] = [];
  for (let n = 3; n < limit; n += 2) {
    if (composite[n]) continue;
    primes.push(n);
    for (let multiple = n * n; multiple < limit; multiple += 2 * n) composite[multiple] = 1;
  }
  return primes;
}

/** The odd primes below 2048. */
export const SMALL_PRIMES: readonly number[] = oddPrimesBelow(TRIAL_LIMIT);

/**
 * The small primes in groups whose product stays below 2^53. One BigInt remainder by a group's product, then exact
 * Number remainders by each prime, is much faster than a BigInt remainder per prime.
 */
const PRIME_GROUPS: readonly { product: bigint; primes: readonly number[] }[] = (() => {
  const groups: { product: bigint; primes: number[] }[] = [];
  let primes: number[] = [];
  let product = 1;
  for (const prime of SMALL_PRIMES) {
    if (product * prime > Number.MAX_SAFE_INTEGER) {
      groups.push({ product: BigInt(product), primes });
      primes = [];
      product = 1;
    }
    primes.push(prime);
    product *= prime;
  }
  groups.push({ product: BigInt(product), primes });
  return groups;
})();

/** True when `n` has no odd prime factor below 2048, or is itself one of those primes. `n` must be odd. */
export function passesTrialDivision(n: bigint): boolean {
  for (const group of PRIME_GROUPS) {
    const rest = Number(n % group.product);
    for (const prime of group.primes) {
      if (rest % prime === 0) return n === BigInt(prime);
    }
  }
  return true;
}

/**
 * Rounds of Miller-Rabin with random bases for a random candidate of this many bits.
 *
 * For random candidates the chance that a composite passes falls much faster than the worst-case 4^-rounds
 * (Damgard, Landrock and Pomerance, 1993). These counts are above those in FIPS 186-4 table C.3 for RSA primes of
 * the same sizes (5 rounds for 1024 bits, 4 for 1536) and in OpenSSL 1.1's table. Smaller sizes, used only in tests,
 * get the worst-case count for a 2^-128 error.
 */
export function millerRabinRounds(bits: number): number {
  if (bits >= 2048) return 5;
  if (bits >= 1536) return 6;
  if (bits >= 1024) return 8;
  return 64;
}

/**
 * One Miller-Rabin round: false if `base` proves the odd number `n` = d * 2^s + 1 composite, true if `n` passes.
 */
function millerRabinRound(n: bigint, d: bigint, s: number, base: bigint): boolean {
  let x = modPow(base, d, n);
  if (x === 1n || x === n - 1n) return true;
  for (let step = 1; step < s; step++) {
    x = (x * x) % n;
    if (x === n - 1n) return true;
    if (x === 1n) return false;
  }
  return false;
}

/** The Miller-Rabin test with `rounds` random bases from 2 to n - 2. `n` must be odd and above 3. */
export function millerRabin(n: bigint, rounds: number, randomBytes: RandomBytes): boolean {
  let d = n - 1n;
  let s = 0;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  for (let round = 0; round < rounds; round++) {
    if (!millerRabinRound(n, d, s, randomBetween(2n, n - 2n, randomBytes))) return false;
  }
  return true;
}

/** True if `n` is prime, with an error chance for composites as described for `millerRabinRounds`. */
export function isProbablePrime(n: bigint, randomBytes: RandomBytes): boolean {
  if (n < 2n) return false;
  if (n === 2n) return true;
  if ((n & 1n) === 0n) return false;
  if (!passesTrialDivision(n)) return false;
  if (n < BigInt(TRIAL_LIMIT) * BigInt(TRIAL_LIMIT)) return true;
  return millerRabin(n, millerRabinRounds(bitLength(n)), randomBytes);
}

/** Thrown by `generatePrime` when the search was cancelled. */
export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}

export type PrimeSearchOptions = {
  randomBytes: RandomBytes;
  /** Called after each candidate that needed the slow test; the search waits for it, so the UI can run. */
  pause: () => Promise<void>;
  /** Checked after each pause: true stops the search with a `CancelledError`. */
  isCancelled: () => boolean;
  /** Called with each candidate that needed the slow test, for a progress count. */
  onCandidate?: () => void;
};

/**
 * A random prime of exactly `bits` bits with its top two bits set, so that the product of two such primes has exactly
 * twice as many bits. That also keeps it above sqrt(2) * 2^(bits - 1), as FIPS 186-5 appendix A.1.3 requires of RSA
 * primes. Each candidate is drawn afresh from the random source; `accept` can reject a prime that does not fit, such
 * as one too close to another.
 */
export async function generatePrime(
  bits: number,
  options: PrimeSearchOptions,
  accept: (prime: bigint) => boolean = () => true,
): Promise<bigint> {
  if (!Number.isInteger(bits) || bits < 16) throw new Error(`Invalid prime size: ${bits}`);
  const topBits = 3n << BigInt(bits - 2);
  const rounds = millerRabinRounds(bits);
  for (;;) {
    const candidate = randomBits(bits, options.randomBytes) | topBits | 1n;
    if (!passesTrialDivision(candidate) || !accept(candidate)) continue;
    const prime = millerRabin(candidate, rounds, options.randomBytes);
    options.onCandidate?.();
    await options.pause();
    if (options.isCancelled()) throw new CancelledError();
    if (prime) return candidate;
  }
}
