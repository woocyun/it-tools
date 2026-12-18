import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';

import * as aesCbc from '../../modules/aes-cbc';

/*
 * AES from the operating system, with no padding or error handling of its own: AES-GCM from CryptoKit through
 * expo-crypto, and AES-CBC from CommonCrypto through the app's own module in modules/aes-cbc. Failures reject.
 * Tests swap this file for __mocks__/aes-platform.ts, which uses Node's crypto, because Jest has neither.
 */

/** Length of a GCM authentication tag, in bytes. CryptoKit always makes 16. */
export const GCM_TAG_BYTES = 16;

/** Whether this build can run AES-CBC. Expo Go cannot: it lacks the app's own module. */
export const cbcAvailable = aesCbc.isAvailable;

export const CBC_UNAVAILABLE = aesCbc.UNAVAILABLE;

/** Returns the ciphertext followed by the tag. */
export async function gcmSeal(
  key: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array> {
  const sealed = await aesEncryptAsync(plaintext, await AESEncryptionKey.import(key), {
    nonce: { bytes: nonce },
    additionalData: aad,
  });
  return sealed.ciphertext({ includeTag: true });
}

/** Rejects when the tag does not match. */
export async function gcmOpen(
  key: Uint8Array,
  nonce: Uint8Array,
  sealed: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array> {
  const box = AESSealedData.fromParts(nonce, sealed, GCM_TAG_BYTES);
  return aesDecryptAsync(box, await AESEncryptionKey.import(key), { additionalData: aad });
}

export function cbcEncrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Promise<Uint8Array> {
  return aesCbc.encrypt(key, iv, plaintext);
}

/** Rejects when the padding is wrong. */
export function cbcDecrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> {
  return aesCbc.decrypt(key, iv, ciphertext);
}
