import { bytesToHex, utf8Encode } from '@/encoding/utf8';

import { DIGEST_BYTES, type HashAlgorithm } from '../hash-text/hash';

/** Block size of each algorithm, in bytes: the length the key is padded to. */
export const BLOCK_BYTES: Record<HashAlgorithm, number> = {
  MD5: 64,
  'SHA-1': 64,
  'SHA-256': 64,
  'SHA-384': 128,
  'SHA-512': 128,
};

/** Hashes `data` and returns the digest as bytes. */
export type DigestBytes = (algorithm: HashAlgorithm, data: Uint8Array) => Promise<Uint8Array>;

const INNER_PAD = 0x36;
const OUTER_PAD = 0x5c;

/**
 * A digest of the wrong length means the hash function is broken, so it throws
 * rather than show a wrong value.
 */
async function digestOf(algorithm: HashAlgorithm, data: Uint8Array, digest: DigestBytes): Promise<Uint8Array> {
  const value = await digest(algorithm, data);
  if (value.length !== DIGEST_BYTES[algorithm]) {
    throw new Error(`${algorithm} returned ${value.length} bytes`);
  }
  return value;
}

function concat(first: Uint8Array, second: Uint8Array): Uint8Array {
  const joined = new Uint8Array(first.length + second.length);
  joined.set(first);
  joined.set(second, first.length);
  return joined;
}

/**
 * HMAC of `message` under `key` (RFC 2104): H((K ^ opad) || H((K ^ ipad) || message)),
 * where K is the key padded with zeros to the block size. A key longer than a
 * block is hashed first.
 */
export async function hmacBytes(
  algorithm: HashAlgorithm,
  key: Uint8Array,
  message: Uint8Array,
  digest: DigestBytes,
): Promise<Uint8Array> {
  const blockBytes = BLOCK_BYTES[algorithm];
  const shortKey = key.length > blockBytes ? await digestOf(algorithm, key, digest) : key;

  const innerKey = new Uint8Array(blockBytes).fill(INNER_PAD);
  const outerKey = new Uint8Array(blockBytes).fill(OUTER_PAD);
  for (let index = 0; index < shortKey.length; index++) {
    innerKey[index] ^= shortKey[index];
    outerKey[index] ^= shortKey[index];
  }

  const inner = await digestOf(algorithm, concat(innerKey, message), digest);
  return digestOf(algorithm, concat(outerKey, inner), digest);
}

/**
 * HMAC of the UTF-8 bytes of `message` under the UTF-8 bytes of `key`.
 *
 * The result is returned as hexadecimal; format it with `formatDigest`.
 */
export async function hmacText(
  algorithm: HashAlgorithm,
  key: string,
  message: string,
  digest: DigestBytes,
): Promise<string> {
  const mac = await hmacBytes(algorithm, utf8Encode(key), utf8Encode(message), digest);
  return bytesToHex(mac, '');
}
