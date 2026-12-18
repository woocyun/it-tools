/// <reference types="node" />

import { createCipheriv, createDecipheriv } from 'node:crypto';

/*
 * Stands in for aes-platform.ts in tests (see jest.setup.ts): Node's AES in place of CryptoKit and CommonCrypto,
 * which Jest cannot reach. aes.test.ts checks it against the NIST vectors, so the tests built on it mean something.
 */

export const GCM_TAG_BYTES = 16;
export const cbcAvailable = true;
export const CBC_UNAVAILABLE = 'AES-CBC is not available.';

function cipherName(key: Uint8Array, mode: 'gcm' | 'cbc'): 'aes-128-gcm' {
  return `aes-${key.length * 8}-${mode}` as 'aes-128-gcm';
}

export async function gcmSeal(
  key: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array> {
  const cipher = createCipheriv(cipherName(key, 'gcm'), key, nonce, { authTagLength: GCM_TAG_BYTES });
  if (aad) cipher.setAAD(aad);
  const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return new Uint8Array(Buffer.concat([body, cipher.getAuthTag()]));
}

export async function gcmOpen(
  key: Uint8Array,
  nonce: Uint8Array,
  sealed: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array> {
  const decipher = createDecipheriv(cipherName(key, 'gcm'), key, nonce, { authTagLength: GCM_TAG_BYTES });
  if (aad) decipher.setAAD(aad);
  decipher.setAuthTag(sealed.subarray(sealed.length - GCM_TAG_BYTES));
  const body = sealed.subarray(0, sealed.length - GCM_TAG_BYTES);
  return new Uint8Array(Buffer.concat([decipher.update(body), decipher.final()]));
}

export async function cbcEncrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Promise<Uint8Array> {
  const cipher = createCipheriv(cipherName(key, 'cbc'), key, iv);
  return new Uint8Array(Buffer.concat([cipher.update(plaintext), cipher.final()]));
}

export async function cbcDecrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> {
  const decipher = createDecipheriv(cipherName(key, 'cbc'), key, iv);
  return new Uint8Array(Buffer.concat([decipher.update(ciphertext), decipher.final()]));
}
