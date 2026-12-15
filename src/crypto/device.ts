import * as Crypto from 'expo-crypto';

import type { HashAlgorithm } from './hash';
import type { DigestBytes } from './hmac';
import type { RandomBytes } from './random';

/** The name expo-crypto gives each algorithm. */
export const EXPO_ALGORITHMS: Record<HashAlgorithm, Crypto.CryptoDigestAlgorithm> = {
  MD5: Crypto.CryptoDigestAlgorithm.MD5,
  'SHA-1': Crypto.CryptoDigestAlgorithm.SHA1,
  'SHA-256': Crypto.CryptoDigestAlgorithm.SHA256,
  'SHA-384': Crypto.CryptoDigestAlgorithm.SHA384,
  'SHA-512': Crypto.CryptoDigestAlgorithm.SHA512,
};

/** Hashes bytes on the device. */
// expo-crypto's type rules out bytes in shared memory, which these never are.
export const deviceDigestBytes: DigestBytes = async (algorithm, data) =>
  new Uint8Array(await Crypto.digest(EXPO_ALGORITHMS[algorithm], data as Uint8Array<ArrayBuffer>));

/** Random bytes from the device's secure random source. */
export const deviceRandomBytes: RandomBytes = (count) => Crypto.getRandomBytes(count);
