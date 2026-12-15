/** Returns `count` cryptographically random bytes. */
export type RandomBytes = (count: number) => Uint8Array;

/**
 * Crockford's Base32: the digits and the uppercase letters without I, L, O and
 * U. The characters are in ASCII order, so encoded values sort like the numbers
 * they stand for.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const TIME_LENGTH = 10;
const RANDOM_BYTES = 10;

/** The latest time a ULID can hold: 48 bits of milliseconds, in the year 10889. */
export const MAX_TIME = 2 ** 48 - 1;

/** The time as 10 characters, most significant first. */
function encodeTime(time: number): string {
  let encoded = '';
  let rest = time;
  for (let index = 0; index < TIME_LENGTH; index++) {
    encoded = ALPHABET[rest % 32] + encoded;
    rest = Math.floor(rest / 32);
  }
  return encoded;
}

/** The bytes as Base32, five bits to a character. Ten bytes make 16 characters. */
function encodeBytes(bytes: Uint8Array): string {
  let encoded = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      encoded += ALPHABET[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  return encoded;
}

/**
 * Generates one ULID: 26 uppercase characters, of which the first 10 hold the
 * Unix time in milliseconds and the last 16 hold 80 random bits.
 *
 * Values created in different milliseconds sort by creation time, as text.
 * Values created in the same millisecond are in no particular order.
 *
 * @param now Unix time in milliseconds.
 */
export function generateUlid(randomBytes: RandomBytes, now: number = Date.now()): string {
  const time = Math.floor(now);
  if (!(time >= 0 && time <= MAX_TIME)) {
    throw new Error(`The time ${now} does not fit in a ULID`);
  }
  const bytes = randomBytes(RANDOM_BYTES);
  if (bytes.length !== RANDOM_BYTES) {
    throw new Error(`Expected ${RANDOM_BYTES} random bytes, got ${bytes.length}`);
  }
  return encodeTime(time) + encodeBytes(bytes);
}

/**
 * Generates `count` ULIDs that share one timestamp.
 *
 * Values made in the same millisecond differ only in their random part, so the
 * batch is returned in ascending order to keep the list sorted. Each value's
 * random part is drawn on its own, not counted up from the one before.
 */
export function generateUlids(
  count: number,
  randomBytes: RandomBytes,
  now: number = Date.now(),
): string[] {
  return Array.from({ length: count }, () => generateUlid(randomBytes, now)).sort();
}
