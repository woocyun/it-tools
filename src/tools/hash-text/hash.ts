export type HashAlgorithm = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

/** Algorithms in the order they are listed, weakest first. */
export const HASH_ALGORITHMS: readonly HashAlgorithm[] = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];

/** Digest length of each algorithm, in bytes. */
export const DIGEST_BYTES: Record<HashAlgorithm, number> = {
  MD5: 16,
  'SHA-1': 20,
  'SHA-256': 32,
  'SHA-384': 48,
  'SHA-512': 64,
};

export type DigestEncoding = 'hex' | 'hex-upper' | 'base64';

/** Hashes the UTF-8 bytes of `text` and returns the digest as hexadecimal. */
export type DigestHex = (algorithm: HashAlgorithm, text: string) => Promise<string>;

export type HashResult = { algorithm: HashAlgorithm; value: string };

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Parses a hexadecimal string, in either case, into bytes. */
export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) {
    throw new Error('Expected an even number of hexadecimal digits');
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index++) {
    bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

/** Standard Base64 (RFC 4648) with padding and no line breaks. */
export function bytesToBase64(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const remaining = bytes.length - index;
    const chunk = (bytes[index] << 16) | ((bytes[index + 1] ?? 0) << 8) | (bytes[index + 2] ?? 0);
    output += BASE64_ALPHABET[(chunk >> 18) & 63];
    output += BASE64_ALPHABET[(chunk >> 12) & 63];
    output += remaining > 1 ? BASE64_ALPHABET[(chunk >> 6) & 63] : '=';
    output += remaining > 2 ? BASE64_ALPHABET[chunk & 63] : '=';
  }
  return output;
}

/** Writes a hexadecimal digest in the chosen encoding. */
export function formatDigest(hex: string, encoding: DigestEncoding): string {
  switch (encoding) {
    case 'hex':
      return hex.toLowerCase();
    case 'hex-upper':
      return hex.toUpperCase();
    case 'base64':
      return bytesToBase64(hexToBytes(hex));
  }
}

/**
 * Hashes `text` with every algorithm.
 *
 * The digests are returned as hexadecimal; format them with `formatDigest`.
 * A digest of the wrong length means the hash function is broken, so it throws
 * rather than show a wrong value.
 */
export async function digestText(text: string, digestHex: DigestHex): Promise<HashResult[]> {
  return Promise.all(
    HASH_ALGORITHMS.map(async (algorithm) => {
      const value = await digestHex(algorithm, text);
      if (value.length !== DIGEST_BYTES[algorithm] * 2) {
        throw new Error(`${algorithm} returned ${value.length / 2} bytes`);
      }
      return { algorithm, value };
    }),
  );
}
