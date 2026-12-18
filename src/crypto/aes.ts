import { CBC_UNAVAILABLE, cbcAvailable, cbcDecrypt, cbcEncrypt, GCM_TAG_BYTES, gcmOpen, gcmSeal } from './aes-platform';

/**
 * AES from Apple's own libraries: AES-GCM from CryptoKit (through expo-crypto) and AES-CBC from CommonCrypto
 * (through the app's module in modules/aes-cbc). The app ships no AES of its own, so its export compliance answer
 * is that it uses only the encryption in Apple's operating system; keep it that way (see README, Releasing).
 * Bytes are copied before they go to native code, so a view into a larger buffer sends only its own bytes.
 */

export { GCM_TAG_BYTES };

const copy = (bytes: Uint8Array): Uint8Array => bytes.slice();

/**
 * AES-GCM encryption (NIST SP 800-38D) with a 16-byte tag. The key is 16, 24 or 32 bytes; the nonce should be
 * 12 bytes and must never be reused with the same key. Returns the ciphertext followed by the tag. `aad` is
 * authenticated but not encrypted.
 */
export function aesGcmEncrypt(
  key: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array> {
  return gcmSeal(copy(key), copy(nonce), copy(plaintext), aad && copy(aad));
}

/**
 * Reverses `aesGcmEncrypt`. Returns null when the tag does not match: a wrong key, or a ciphertext, nonce or
 * `aad` that was changed. No plaintext is returned in that case.
 */
export async function aesGcmDecrypt(
  key: Uint8Array,
  nonce: Uint8Array,
  sealed: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array | null> {
  if (sealed.length < GCM_TAG_BYTES) return null;
  try {
    return await gcmOpen(copy(key), copy(nonce), copy(sealed), aad && copy(aad));
  } catch {
    return null;
  }
}

/** AES-CBC encryption with PKCS#7 padding. Unauthenticated: use only for compatibility. */
export function aesCbcEncrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Promise<Uint8Array> {
  return cbcEncrypt(copy(key), copy(iv), copy(plaintext));
}

/**
 * Reverses `aesCbcEncrypt`. Returns null when the padding is wrong, which a wrong key usually, but not always,
 * causes: CBC cannot detect a wrong key or a changed ciphertext reliably. Throws, rather than returning null,
 * in a build without AES-CBC, so that is not mistaken for a wrong passphrase.
 */
export async function aesCbcDecrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array | null> {
  if (ciphertext.length === 0 || ciphertext.length % 16 !== 0) return null;
  if (!cbcAvailable) throw new Error(CBC_UNAVAILABLE);
  try {
    return await cbcDecrypt(copy(key), copy(iv), copy(ciphertext));
  } catch {
    return null;
  }
}
