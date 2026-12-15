import { hmacBytes, type DigestBytes } from '@/crypto/hmac';
import type { RandomBytes } from '@/crypto/random';
import { base32ToBytes, bytesToBase32 } from '@/encoding/base32';

export type OtpType = 'totp' | 'hotp';

export type OtpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';

/** Algorithms in the order they are offered. SHA-1 is what nearly every service uses. */
export const OTP_ALGORITHMS: readonly OtpAlgorithm[] = ['SHA-1', 'SHA-256', 'SHA-512'];

export type OtpDigits = 6 | 8;

export const OTP_DIGITS: readonly OtpDigits[] = [6, 8];

export const DEFAULT_PERIOD = 30;
/** The longest period accepted, in seconds: one hour. */
export const MAX_PERIOD = 3600;

/** Bytes in a generated secret: 160 bits, the length RFC 4226 recommends. */
export const DEFAULT_SECRET_BYTES = 20;
/** RFC 4226 asks for a secret of at least 128 bits. */
const MIN_SECRET_BYTES = 16;

export type SecretResult = { ok: true; key: Uint8Array; note: string } | { ok: false; error: string };

/**
 * Reads a Base32 secret as authenticator apps do: lowercase letters, spaces
 * and missing `=` padding are fine.
 */
export function parseSecret(text: string): SecretResult {
  if (text.trim() === '') return { ok: false, error: 'Enter a Base32 secret, or generate one.' };
  const decoded = base32ToBytes(text);
  if (!decoded.ok) return { ok: false, error: decoded.error };
  const bytes = decoded.bytes.length;
  if (bytes === 0) return { ok: false, error: 'Not Base32: the secret is too short to hold a byte.' };
  const size = `${bytes * 8}-bit secret (${bytes === 1 ? '1 byte' : `${bytes} bytes`}).`;
  const note = bytes < MIN_SECRET_BYTES ? `${size} RFC 4226 asks for at least 128 bits.` : size;
  return { ok: true, key: decoded.bytes, note };
}

/** Writes a secret as authenticator apps show it: uppercase Base32 with no spaces or padding. */
export function normalizeSecret(text: string): string {
  return text.replace(/[\s=]+/g, '').toUpperCase();
}

/** A new random secret, in Base32 with no padding. */
export function generateSecret(randomBytes: RandomBytes, bytes = DEFAULT_SECRET_BYTES): string {
  const key = randomBytes(bytes);
  if (key.length !== bytes) throw new Error(`The random source returned ${key.length} bytes, not ${bytes}`);
  return bytesToBase32(key, { padding: false });
}

/** The counter as the 8-byte big-endian value that is signed. */
function counterBytes(counter: number): Uint8Array {
  if (!Number.isSafeInteger(counter) || counter < 0) throw new Error(`Invalid counter: ${counter}`);
  const bytes = new Uint8Array(8);
  let high = Math.floor(counter / 2 ** 32);
  let low = counter % 2 ** 32;
  for (let index = 7; index >= 4; index--) {
    bytes[index] = low & 255;
    low = Math.floor(low / 256);
    bytes[index - 4] = high & 255;
    high = Math.floor(high / 256);
  }
  return bytes;
}

/**
 * Dynamic truncation (RFC 4226 section 5.3): the low 4 bits of the last byte
 * pick an offset, and the 31 bits read from there are the result.
 */
export function truncate(mac: Uint8Array): number {
  const offset = mac[mac.length - 1] & 15;
  return (
    ((mac[offset] & 127) * 2 ** 24) + (mac[offset + 1] << 16) + (mac[offset + 2] << 8) + mac[offset + 3]
  );
}

export type CodeOptions = { algorithm: OtpAlgorithm; digits: OtpDigits };

/** The HOTP code for `counter` (RFC 4226), with leading zeros. */
export async function hotp(
  key: Uint8Array,
  counter: number,
  { algorithm, digits }: CodeOptions,
  digest: DigestBytes,
): Promise<string> {
  const mac = await hmacBytes(algorithm, key, counterBytes(counter), digest);
  return String(truncate(mac) % 10 ** digits).padStart(digits, '0');
}

/** The TOTP time step (RFC 6238) at `unixMs`, counting from the Unix epoch. */
export function timeStep(unixMs: number, period: number): number {
  return Math.floor(unixMs / (period * 1000));
}

/** Whole seconds until the next time step, from `period` down to 1. */
export function secondsLeft(unixMs: number, period: number): number {
  return period - (Math.floor(unixMs / 1000) % period);
}

/** The TOTP code at `unixMs` (RFC 6238). */
export async function totp(
  key: Uint8Array,
  unixMs: number,
  period: number,
  options: CodeOptions,
  digest: DigestBytes,
): Promise<string> {
  return hotp(key, timeStep(unixMs, period), options, digest);
}

/** The codes for the counter or time step before, at and after `center`. */
export type CodeWindow = { previous: string | null; current: string; next: string };

/** The codes around `center`. There is no code before counter 0. */
export async function codeWindow(
  key: Uint8Array,
  center: number,
  options: CodeOptions,
  digest: DigestBytes,
): Promise<CodeWindow> {
  const [previous, current, next] = await Promise.all([
    center > 0 ? hotp(key, center - 1, options, digest) : null,
    hotp(key, center, options, digest),
    hotp(key, center + 1, options, digest),
  ]);
  return { previous, current, next };
}

export type CheckResult =
  | { kind: 'empty' }
  | { kind: 'invalid'; message: string }
  | { kind: 'match'; offset: -1 | 0 | 1 }
  | { kind: 'no-match' };

/** Compares every digit, so the time taken does not depend on where the first difference is. */
function sameCode(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

/**
 * Checks a typed code against the window. Spaces are ignored, since codes are
 * often shown as two groups.
 */
export function checkCode(input: string, window: CodeWindow, digits: OtpDigits): CheckResult {
  const code = input.replace(/\s+/g, '');
  if (code === '') return { kind: 'empty' };
  if (!/^\d+$/.test(code)) return { kind: 'invalid', message: 'A code is made of digits only.' };
  if (code.length !== digits) {
    return { kind: 'invalid', message: `This code has ${code.length} digits; the settings give ${digits}.` };
  }
  if (sameCode(code, window.current)) return { kind: 'match', offset: 0 };
  if (window.previous !== null && sameCode(code, window.previous)) return { kind: 'match', offset: -1 };
  if (sameCode(code, window.next)) return { kind: 'match', offset: 1 };
  return { kind: 'no-match' };
}

/** Writes a code in two groups, as authenticator apps show it: "123 456", "1234 5678". */
export function groupCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

export type NumberResult = { ok: true; value: number } | { ok: false; error: string };

/** Reads a period in whole seconds, from 1 to `MAX_PERIOD`. */
export function parsePeriod(text: string): NumberResult {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'The period is a whole number of seconds.' };
  const value = Number(trimmed);
  if (value < 1 || value > MAX_PERIOD) {
    return { ok: false, error: `The period is from 1 to ${MAX_PERIOD} seconds.` };
  }
  return { ok: true, value };
}

/** Reads an HOTP counter: a whole number from 0 to 2^53 - 1. */
export function parseCounter(text: string): NumberResult {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'The counter is a whole number from 0.' };
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) {
    return { ok: false, error: `The counter is at most ${Number.MAX_SAFE_INTEGER}.` };
  }
  return { ok: true, value };
}
