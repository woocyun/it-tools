import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * PBKDF2 with HMAC-SHA-256 (RFC 8018 section 5.2), from @noble/hashes.
 *
 * It runs in slices of 50 ms and hands control back to the event loop between them, so a slow
 * derivation does not freeze the screen. Each hand-back costs a timer, so shorter slices cost more:
 * measured in Hermes, 10 ms slices took nearly twice as long in all, 50 ms about 5% longer than
 * one uninterrupted run. Hermes has no WebCrypto, so this is plain JavaScript, about 27,000
 * iterations a second on a recent device: keep the iteration count in mind.
 */
export function pbkdf2Sha256(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  length: number,
): Promise<Uint8Array> {
  if (!Number.isInteger(iterations) || iterations < 1) {
    return Promise.reject(new Error('The iteration count must be a whole number of at least 1.'));
  }
  return pbkdf2Async(sha256, password, salt, { c: iterations, dkLen: length, asyncTick: 50 });
}
