export type UuidVersion = 'v4' | 'v7';

/** Returns `count` cryptographically random bytes. */
export type RandomBytes = (count: number) => Uint8Array;

/**
 * Generates one UUID as a lowercase string (RFC 9562).
 *
 * Version 4 is random apart from the version and variant bits. Version 7 puts
 * the Unix time in milliseconds in the first 48 bits and fills the rest with
 * random bits, so values created in different milliseconds sort by creation
 * time. Values created in the same millisecond are in no particular order.
 *
 * @param now Unix time in milliseconds, used by version 7.
 */
export function generateUuid(
  version: UuidVersion,
  randomBytes: RandomBytes,
  now: number = Date.now(),
): string {
  const bytes = Uint8Array.from(randomBytes(16));
  if (bytes.length !== 16) {
    throw new Error(`Expected 16 random bytes, got ${bytes.length}`);
  }

  if (version === 'v7') {
    let time = Math.floor(now);
    for (let index = 5; index >= 0; index--) {
      bytes[index] = time % 256;
      time = Math.floor(time / 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x70;
  } else {
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
  }
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/**
 * Generates `count` UUIDs that share one timestamp.
 *
 * Version 7 values made in the same millisecond differ only in their random
 * bits, so the batch is returned in ascending order to keep the list sorted.
 */
export function generateUuids(
  version: UuidVersion,
  count: number,
  randomBytes: RandomBytes,
  now: number = Date.now(),
): string[] {
  const uuids = Array.from({ length: count }, () => generateUuid(version, randomBytes, now));
  return version === 'v7' ? uuids.sort() : uuids;
}
