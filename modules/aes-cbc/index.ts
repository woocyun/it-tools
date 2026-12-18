import { requireOptionalNativeModule } from 'expo';

/** The native side, in ios/AesCbcModule.swift: AES-CBC with PKCS#7 padding from CommonCrypto. */
type AesCbcNative = {
  encrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Promise<Uint8Array>;
  /** Rejects when the padding is wrong, which a wrong key or a changed ciphertext usually causes. */
  decrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array>;
};

// Missing in Expo Go, which has only the native modules Expo ships: the app's own build has it.
const native = requireOptionalNativeModule<AesCbcNative>('AesCbc');

export const UNAVAILABLE =
  'The OpenSSL format needs the app\u2019s own build: AES-CBC is not available in Expo Go.';

/** Whether this build has the module. */
export const isAvailable = native != null;

function nativeModule(): AesCbcNative {
  if (!native) throw new Error(UNAVAILABLE);
  return native;
}

export function encrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Promise<Uint8Array> {
  return nativeModule().encrypt(key, iv, plaintext);
}

export function decrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> {
  return nativeModule().decrypt(key, iv, ciphertext);
}
