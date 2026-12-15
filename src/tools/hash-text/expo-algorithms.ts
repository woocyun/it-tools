import * as Crypto from 'expo-crypto';

import type { HashAlgorithm } from './hash';

/** The name expo-crypto gives each algorithm. */
export const EXPO_ALGORITHMS: Record<HashAlgorithm, Crypto.CryptoDigestAlgorithm> = {
  MD5: Crypto.CryptoDigestAlgorithm.MD5,
  'SHA-1': Crypto.CryptoDigestAlgorithm.SHA1,
  'SHA-256': Crypto.CryptoDigestAlgorithm.SHA256,
  'SHA-384': Crypto.CryptoDigestAlgorithm.SHA384,
  'SHA-512': Crypto.CryptoDigestAlgorithm.SHA512,
};
