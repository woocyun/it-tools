import type { RandomBytes } from './random';

/** Reads big-endian bytes as a non-negative whole number. */
export function bytesToBigInt(bytes: Uint8Array): bigint {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
}

/**
 * Writes a non-negative whole number as big-endian bytes: the fewest that hold it (one byte for zero), or exactly
 * `length` bytes, padded with leading zeros. Throws if it is negative or does not fit.
 */
export function bigIntToBytes(value: bigint, length?: number): Uint8Array {
  if (value < 0n) throw new Error('Expected a non-negative number');
  const needed = Math.max(1, Math.ceil(bitLength(value) / 8));
  const size = length ?? needed;
  if (needed > size && value !== 0n) throw new Error(`The number needs ${needed} bytes, more than ${size}`);
  const bytes = new Uint8Array(size);
  let rest = value;
  for (let index = size - 1; index >= 0 && rest > 0n; index--) {
    bytes[index] = Number(rest & 0xffn);
    rest >>= 8n;
  }
  return bytes;
}

/** The number of bits needed to write a non-negative whole number: 0 for zero. */
export function bitLength(value: bigint): number {
  if (value < 0n) throw new Error('Expected a non-negative number');
  return value === 0n ? 0 : value.toString(2).length;
}

/** `value` modulo `modulus`, always from 0 to `modulus - 1`, also for a negative value. */
export function mod(value: bigint, modulus: bigint): bigint {
  const rest = value % modulus;
  return rest < 0n ? rest + modulus : rest;
}

/** Bits read at a time by `modPow`: it then needs 2^(WINDOW - 1) precomputed odd powers. */
const WINDOW = 5;

/**
 * `base` to the power `exponent`, modulo `modulus`, for a non-negative exponent and a modulus above 1.
 *
 * Sliding-window exponentiation: one squaring per bit of the exponent, but only one multiplication per run of up to
 * five bits, so about a fifth of the multiplications of plain square-and-multiply.
 */
export function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  if (modulus <= 1n) throw new Error('The modulus must be above 1');
  if (exponent < 0n) throw new Error('Expected a non-negative exponent');
  const b = mod(base, modulus);
  if (exponent === 0n) return 1n;
  const bits = exponent.toString(2);
  if (bits.length <= 16) {
    let result = 1n;
    for (const bit of bits) {
      result = (result * result) % modulus;
      if (bit === '1') result = (result * b) % modulus;
    }
    return result;
  }
  // odd[i] is b^(2i + 1).
  const square = (b * b) % modulus;
  const odd: bigint[] = [b];
  for (let index = 1; index < 1 << (WINDOW - 1); index++) odd.push((odd[index - 1] * square) % modulus);

  let result = 1n;
  let index = 0;
  while (index < bits.length) {
    if (bits[index] === '0') {
      result = (result * result) % modulus;
      index++;
      continue;
    }
    // The longest run of at most WINDOW bits that starts here and ends in a 1.
    let end = Math.min(index + WINDOW, bits.length);
    while (bits[end - 1] === '0') end--;
    const window = parseInt(bits.slice(index, end), 2);
    for (let step = index; step < end; step++) result = (result * result) % modulus;
    result = (result * odd[(window - 1) >> 1]) % modulus;
    index = end;
  }
  return result;
}

/** The greatest common divisor of two non-negative whole numbers. */
export function gcd(a: bigint, b: bigint): bigint {
  let x = a;
  let y = b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
}

/** The inverse of `value` modulo `modulus`: the x with value * x = 1 (mod modulus). Throws if there is none. */
export function modInverse(value: bigint, modulus: bigint): bigint {
  // Extended Euclid, keeping only the coefficient of `value`.
  let [oldR, r] = [mod(value, modulus), modulus];
  let [oldS, s] = [1n, 0n];
  while (r !== 0n) {
    const quotient = oldR / r;
    [oldR, r] = [r, oldR - quotient * r];
    [oldS, s] = [s, oldS - quotient * s];
  }
  if (oldR !== 1n) throw new Error('The number has no inverse for this modulus');
  return mod(oldS, modulus);
}

/**
 * A uniform random whole number with exactly `bits` bits or fewer: from 0 to 2^bits - 1. Whole random bytes are
 * drawn and the extra high bits dropped, which keeps the result uniform.
 */
export function randomBits(bits: number, randomBytes: RandomBytes): bigint {
  if (!Number.isInteger(bits) || bits < 1) throw new Error(`Invalid bit count: ${bits}`);
  const count = Math.ceil(bits / 8);
  const bytes = randomBytes(count);
  if (bytes.length !== count) throw new Error(`Expected ${count} random bytes, got ${bytes.length}`);
  return bytesToBigInt(bytes) & ((1n << BigInt(bits)) - 1n);
}

/** Draws again at most this many times; a working source needs more than one draw less than half the time. */
const MAX_DRAWS = 128;

/** A uniform random whole number from `min` to `max`, both included, by rejection sampling. */
export function randomBetween(min: bigint, max: bigint, randomBytes: RandomBytes): bigint {
  if (max < min) throw new Error('The maximum is below the minimum');
  const span = max - min + 1n;
  if (span === 1n) return min;
  const bits = bitLength(span - 1n);
  for (let draw = 0; draw < MAX_DRAWS; draw++) {
    const value = randomBits(bits, randomBytes);
    if (value < span) return min + value;
  }
  throw new Error('The random source returned no usable bytes');
}
