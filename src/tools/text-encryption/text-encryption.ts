import { aesCbcDecrypt, aesCbcEncrypt, aesGcmDecrypt, aesGcmEncrypt, GCM_TAG_BYTES } from '@/crypto/aes';
import { pbkdf2Sha256 } from '@/crypto/pbkdf2';
import type { RandomBytes } from '@/crypto/random';
import { base64ToBytes, bytesToBase64 } from '@/encoding/base64';
import { utf8Decode, utf8Encode } from '@/encoding/utf8';

/*
 * The app's format, version 1: Base64 (standard alphabet, padded) of these bytes:
 *
 *   offset  length  field
 *   0       1       version, 1
 *   1       4       PBKDF2-HMAC-SHA-256 iteration count, unsigned big-endian
 *   5       16      salt, random
 *   21      12      nonce, random
 *   33      n + 16  AES-256-GCM ciphertext of the UTF-8 text, then its 16-byte tag
 *
 * The 256-bit key is PBKDF2-HMAC-SHA-256(passphrase as UTF-8, salt, iterations). The first 33
 * bytes (the header) are the GCM additional data, so changing the version, the iteration count,
 * the salt or the nonce fails the tag check just as changing the ciphertext does.
 *
 * OpenSSL's format, from `openssl enc -aes-256-cbc -pbkdf2 [-iter n] -a`: Base64 of "Salted__",
 * an 8-byte salt and the AES-256-CBC ciphertext with PKCS#7 padding. The key and IV are the first
 * 32 and next 16 bytes of PBKDF2-HMAC-SHA-256(passphrase, salt, n), where n is 10,000 unless
 * `-iter` says otherwise. The iteration count is not stored, and nothing is authenticated.
 */

export const FORMAT_VERSION = 1;

/**
 * Iterations for new text. OWASP recommends 600,000 for PBKDF2-HMAC-SHA-256 (Password Storage
 * Cheat Sheet), but Hermes runs this pure-JavaScript PBKDF2 at about 27,000 iterations a second
 * (measured in a release bundle in the iOS simulator), so 600,000 takes over 20 seconds to encrypt
 * and as long again to decrypt. The default is 100,000, about 4 seconds; 600,000 is offered.
 */
export const DEFAULT_ITERATIONS = 100_000;

/** OWASP's recommendation, offered as the slower, stronger choice. */
export const STRONG_ITERATIONS = 600_000;

/** Iteration counts outside this range are refused when reading, so a changed header cannot stall the app. */
export const MAX_ITERATIONS = 10_000_000;

/** `openssl enc -pbkdf2` uses this many iterations unless given `-iter`. */
export const OPENSSL_DEFAULT_ITERATIONS = 10_000;

const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const KEY_BYTES = 32;
const HEADER_BYTES = 1 + 4 + SALT_BYTES + NONCE_BYTES;

const OPENSSL_MAGIC = utf8Encode('Salted__');
const OPENSSL_SALT_BYTES = 8;
const OPENSSL_IV_BYTES = 16;

export const WRONG_PASSPHRASE = 'Wrong passphrase, or the text was changed.';
export const WRONG_PASSPHRASE_OPENSSL = 'Wrong passphrase or iteration count, or the text was changed.';

export type Format = 'app' | 'openssl';

export type EncryptOptions = {
  format: Format;
  /** PBKDF2 iterations. Defaults to `DEFAULT_ITERATIONS`, or OpenSSL's default for its format. */
  iterations?: number;
  random: RandomBytes;
};

export type DecryptResult =
  | { ok: true; text: string; format: Format; iterations: number }
  | { ok: false; error: string };

/** Which format the pasted text is in, without the passphrase. */
export type Inspection =
  | { ok: true; format: 'app'; iterations: number }
  | { ok: true; format: 'openssl' }
  | { ok: false; error: string };

function concat(...parts: Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((byte, index) => bytes[index] === byte);
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function randomOf(random: RandomBytes, count: number): Uint8Array {
  const bytes = random(count);
  if (bytes.length !== count) throw new Error('The random source returned the wrong number of bytes.');
  return bytes;
}

export function isValidIterations(iterations: number, format: Format): boolean {
  const min = format === 'app' ? 1000 : 1;
  return Number.isInteger(iterations) && iterations >= min && iterations <= MAX_ITERATIONS;
}

/** Encrypts `text` under `passphrase` and returns the Base64 string. Slow: it derives a key. */
export async function encryptText(text: string, passphrase: string, options: EncryptOptions): Promise<string> {
  const { format, random } = options;
  const iterations =
    options.iterations ?? (format === 'app' ? DEFAULT_ITERATIONS : OPENSSL_DEFAULT_ITERATIONS);
  if (!isValidIterations(iterations, format)) throw new Error('Invalid iteration count.');
  const password = utf8Encode(passphrase);
  const plaintext = utf8Encode(text);

  if (format === 'openssl') {
    const salt = randomOf(random, OPENSSL_SALT_BYTES);
    const derived = await pbkdf2Sha256(password, salt, iterations, KEY_BYTES + OPENSSL_IV_BYTES);
    const ciphertext = await aesCbcEncrypt(derived.subarray(0, KEY_BYTES), derived.subarray(KEY_BYTES), plaintext);
    return bytesToBase64(concat(OPENSSL_MAGIC, salt, ciphertext));
  }

  const salt = randomOf(random, SALT_BYTES);
  const nonce = randomOf(random, NONCE_BYTES);
  const header = new Uint8Array(HEADER_BYTES);
  header[0] = FORMAT_VERSION;
  header[1] = (iterations >>> 24) & 0xff;
  header[2] = (iterations >>> 16) & 0xff;
  header[3] = (iterations >>> 8) & 0xff;
  header[4] = iterations & 0xff;
  header.set(salt, 5);
  header.set(nonce, 5 + SALT_BYTES);
  const key = await pbkdf2Sha256(password, salt, iterations, KEY_BYTES);
  return bytesToBase64(concat(header, await aesGcmEncrypt(key, nonce, plaintext, header)));
}

type Parsed =
  | { ok: true; format: 'app'; bytes: Uint8Array; iterations: number }
  | { ok: true; format: 'openssl'; bytes: Uint8Array }
  | { ok: false; error: string };

function parse(input: string): Parsed {
  const decoded = base64ToBytes(input.trim());
  if (!decoded.ok) return decoded;
  const bytes = decoded.bytes;

  if (startsWith(bytes, OPENSSL_MAGIC)) {
    const body = bytes.length - OPENSSL_MAGIC.length - OPENSSL_SALT_BYTES;
    if (body <= 0 || body % 16 !== 0) {
      return { ok: false, error: 'This OpenSSL text is cut short: its length is not whole AES blocks.' };
    }
    return { ok: true, format: 'openssl', bytes };
  }
  if (bytes.length === 0) return { ok: false, error: 'There is nothing to decrypt.' };
  if (bytes[0] !== FORMAT_VERSION) {
    return {
      ok: false,
      error: 'Not text encrypted by this tool or by "openssl enc -pbkdf2": the first byte is not a known version.',
    };
  }
  if (bytes.length < HEADER_BYTES + GCM_TAG_BYTES) {
    return { ok: false, error: 'This text is cut short: it is too short to hold the salt, nonce and tag.' };
  }
  const iterations = readUint32(bytes, 1);
  if (!isValidIterations(iterations, 'app')) {
    return { ok: false, error: `The iteration count in the text, ${iterations}, is out of range: it was changed.` };
  }
  return { ok: true, format: 'app', bytes, iterations };
}

/** Says which format the text is in, so the screen can ask for OpenSSL's iteration count. */
export function inspect(input: string): Inspection {
  const parsed = parse(input);
  if (!parsed.ok) return parsed;
  return parsed.format === 'app' ? { ok: true, format: 'app', iterations: parsed.iterations } : { ok: true, format: 'openssl' };
}

/**
 * Decrypts text in either format. `opensslIterations` is used only for OpenSSL's format, which does
 * not store it. A wrong passphrase gives an error, never garbage, in the app's format; in OpenSSL's
 * format it gives an error almost always.
 */
export async function decryptText(
  input: string,
  passphrase: string,
  opensslIterations: number = OPENSSL_DEFAULT_ITERATIONS,
): Promise<DecryptResult> {
  const parsed = parse(input);
  if (!parsed.ok) return parsed;
  const password = utf8Encode(passphrase);
  const { bytes } = parsed;

  if (parsed.format === 'openssl') {
    if (!isValidIterations(opensslIterations, 'openssl')) {
      return { ok: false, error: 'The iteration count must be a whole number from 1 to 10,000,000.' };
    }
    const saltEnd = OPENSSL_MAGIC.length + OPENSSL_SALT_BYTES;
    const derived = await pbkdf2Sha256(
      password,
      bytes.subarray(OPENSSL_MAGIC.length, saltEnd),
      opensslIterations,
      KEY_BYTES + OPENSSL_IV_BYTES,
    );
    const plaintext = await aesCbcDecrypt(derived.subarray(0, KEY_BYTES), derived.subarray(KEY_BYTES), bytes.subarray(saltEnd));
    const text = plaintext && utf8Decode(plaintext);
    if (text == null) return { ok: false, error: WRONG_PASSPHRASE_OPENSSL };
    return { ok: true, text, format: 'openssl', iterations: opensslIterations };
  }

  const header = bytes.subarray(0, HEADER_BYTES);
  const salt = header.subarray(5, 5 + SALT_BYTES);
  const nonce = header.subarray(5 + SALT_BYTES);
  const key = await pbkdf2Sha256(password, salt, parsed.iterations, KEY_BYTES);
  const plaintext = await aesGcmDecrypt(key, nonce, bytes.subarray(HEADER_BYTES), header);
  if (!plaintext) return { ok: false, error: WRONG_PASSPHRASE };
  const text = utf8Decode(plaintext);
  if (text == null) {
    return { ok: false, error: 'The passphrase is right, but what was encrypted is not UTF-8 text.' };
  }
  return { ok: true, text, format: 'app', iterations: parsed.iterations };
}
