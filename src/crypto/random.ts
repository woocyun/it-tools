/** Returns `count` cryptographically random bytes. */
export type RandomBytes = (count: number) => Uint8Array;

/** The largest bound `randomBelow` accepts: 2^48, six random bytes, well inside a double's exact whole numbers. */
export const MAX_RANDOM_BOUND = 2 ** 48;

/**
 * How many rounds of random bytes may yield nothing before the source is taken to be broken. A working source wastes
 * a draw less than half the time.
 */
const MAX_EMPTY_ROUNDS = 64;

/**
 * A uniform random whole number from 0 to `bound - 1`, for a bound from 1 to 2^48.
 *
 * Random bytes, high byte first, make a number from 0 to 256^n - 1: two bytes for bounds up to 65536, and one more for
 * each further factor of 256. It is used only if it falls below the largest multiple of `bound` that fits, and is
 * otherwise drawn again: taking every number modulo `bound` would make the low results more likely.
 */
export function randomBelow(bound: number, randomBytes: RandomBytes): number {
  if (!Number.isInteger(bound) || bound < 1 || bound > MAX_RANDOM_BOUND) throw new Error(`Invalid bound: ${bound}`);
  let size = 2;
  while (256 ** size < bound) size++;
  const span = 256 ** size;
  const limit = span - (span % bound);
  for (let round = 0; round < MAX_EMPTY_ROUNDS; round++) {
    const bytes = randomBytes(size);
    if (bytes.length !== size) throw new Error(`Expected ${size} random bytes, got ${bytes.length}`);
    let value = 0;
    for (const byte of bytes) value = value * 256 + byte;
    if (value < limit) return value % bound;
  }
  throw new Error('The random source returned no usable bytes');
}
