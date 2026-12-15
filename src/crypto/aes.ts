import { cbc, gcm } from '@noble/ciphers/aes.js';

/**
 * AES wrappers over @noble/ciphers, an audited pure-JavaScript implementation. Hermes has no
 * WebCrypto and expo-crypto has no ciphers, so the app does not write its own AES.
 */

/** Length of a GCM authentication tag, in bytes. */
export const GCM_TAG_BYTES = 16;

/**
 * AES-GCM encryption (NIST SP 800-38D) with a 16-byte tag. The key is 16, 24 or 32 bytes; the
 * nonce should be 12 bytes and must never be reused with the same key. Returns the ciphertext
 * followed by the tag. `aad` is authenticated but not encrypted.
 */
export function aesGcmEncrypt(
  key: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  aad?: Uint8Array,
): Uint8Array {
  return gcm(key, nonce, aad).encrypt(plaintext);
}

/**
 * Reverses `aesGcmEncrypt`. Returns null when the tag does not match: a wrong key, or a
 * ciphertext, nonce or `aad` that was changed. No plaintext is returned in that case.
 */
export function aesGcmDecrypt(
  key: Uint8Array,
  nonce: Uint8Array,
  sealed: Uint8Array,
  aad?: Uint8Array,
): Uint8Array | null {
  if (sealed.length < GCM_TAG_BYTES) return null;
  try {
    return gcm(key, nonce, aad).decrypt(sealed);
  } catch {
    return null;
  }
}

/** AES-CBC encryption with PKCS#7 padding. Unauthenticated: use only for compatibility. */
export function aesCbcEncrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Uint8Array {
  return cbc(key, iv).encrypt(plaintext);
}

/**
 * Reverses `aesCbcEncrypt`. Returns null when the padding is wrong, which a wrong key usually,
 * but not always, causes: CBC cannot detect a wrong key or a changed ciphertext reliably.
 */
export function aesCbcDecrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array): Uint8Array | null {
  if (ciphertext.length === 0 || ciphertext.length % 16 !== 0) return null;
  try {
    return cbc(key, iv).decrypt(ciphertext);
  } catch {
    return null;
  }
}
