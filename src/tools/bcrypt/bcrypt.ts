import type { RandomBytes } from '@/crypto/random';
import { utf8Encode } from '@/encoding/utf8';

import { bcryptjs as bcrypt } from './bcryptjs';

export const MIN_COST = 4;
export const MAX_COST = 16;
export const DEFAULT_COST = 10;

/** Bcrypt reads at most this many bytes of the password. */
export const MAX_PASSWORD_BYTES = 72;

/** Bytes of salt in a bcrypt hash, written as 22 characters. */
const SALT_BYTES = 16;

/** The highest cost the bcrypt format allows, which is what a hash to check may use. */
const FORMAT_MAX_COST = 31;

export type BcryptVersion = '2a' | '2b' | '2y';

export type ParsedHash = {
  version: BcryptVersion;
  cost: number;
  /** The 22-character salt. */
  salt: string;
  /** The 31-character checksum. */
  checksum: string;
};

export type ParseResult = ({ ok: true } & ParsedHash) | { ok: false; error: string };

/** Characters of bcrypt's own Base64 alphabet. */
const BCRYPT_BASE64 = /^[./A-Za-z0-9]*$/;

/** Splits a bcrypt hash into its parts, or says in a short sentence why it is not one. */
export function parseHash(input: string): ParseResult {
  const hash = input.trim();
  if (hash === '') return { ok: false, error: 'Enter a bcrypt hash.' };
  const prefix = /^\$2([a-z]?)\$/.exec(hash);
  if (!prefix) {
    return { ok: false, error: 'Not a bcrypt hash: it should start with $2a$, $2b$ or $2y$.' };
  }
  const version = `2${prefix[1]}`;
  if (version !== '2a' && version !== '2b' && version !== '2y') {
    return { ok: false, error: `$${version}$ hashes are not supported: use $2a$, $2b$ or $2y$.` };
  }
  const costMatch = /^(\d\d)\$/.exec(hash.slice(4));
  if (!costMatch) {
    return { ok: false, error: 'The cost after the version should be two digits followed by $, as in $2b$10$.' };
  }
  const cost = Number(costMatch[1]);
  if (cost < MIN_COST || cost > FORMAT_MAX_COST) {
    return { ok: false, error: `A cost of ${cost} is outside the range bcrypt allows, 04 to 31.` };
  }
  const rest = hash.slice(7);
  if (!BCRYPT_BASE64.test(rest)) {
    return {
      ok: false,
      error: 'The salt and checksum may only contain letters, digits, "." and "/".',
    };
  }
  if (hash.length !== 60) {
    return { ok: false, error: `A bcrypt hash is 60 characters long; this one is ${hash.length}.` };
  }
  return { ok: true, version, cost, salt: rest.slice(0, 22), checksum: rest.slice(22) };
}

/** The length of the password in UTF-8, which is what bcrypt reads. */
export function passwordBytes(password: string): number {
  return utf8Encode(password).length;
}

/**
 * A warning when bcrypt would ignore part of the password, or null. Bcrypt reads only the
 * first 72 bytes, so any two passwords that share those bytes give the same hash.
 */
export function lengthWarning(password: string): string | null {
  const bytes = passwordBytes(password);
  if (bytes <= MAX_PASSWORD_BYTES) return null;
  return (
    `This password is ${bytes} bytes in UTF-8. Bcrypt reads only the first ${MAX_PASSWORD_BYTES} ` +
    `and ignores the other ${bytes - MAX_PASSWORD_BYTES}, so any password that starts with the same ` +
    `${MAX_PASSWORD_BYTES} bytes matches the hash.`
  );
}

/** A `$2b$` salt for the given cost, from 16 random bytes. */
export function makeSalt(cost: number, randomBytes: RandomBytes): string {
  if (!Number.isInteger(cost) || cost < MIN_COST || cost > MAX_COST) {
    throw new RangeError(`Cost must be a whole number from ${MIN_COST} to ${MAX_COST}.`);
  }
  const bytes = Array.from(randomBytes(SALT_BYTES));
  return `$2b$${String(cost).padStart(2, '0')}$${bcrypt.encodeBase64(bytes, SALT_BYTES)}`;
}

/**
 * Hashes a password with a fresh random salt. The work runs in slices of about 100 ms, so the
 * screen stays responsive; `onProgress` receives a fraction from 0 to 1 between slices.
 */
export function hashPassword(
  password: string,
  cost: number,
  randomBytes: RandomBytes,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const salt = makeSalt(cost, randomBytes);
  return new Promise((resolve, reject) => {
    bcrypt.hash(
      password,
      salt,
      (error, hash) => (error || hash === undefined ? reject(error ?? new Error('No hash')) : resolve(hash)),
      onProgress,
    );
  });
}

export type CheckResult = { ok: true; match: boolean; hash: ParsedHash } | { ok: false; error: string };

/** Checks a password against a bcrypt hash, in slices as `hashPassword` does. */
export async function checkPassword(
  password: string,
  hash: string,
  onProgress?: (fraction: number) => void,
): Promise<CheckResult> {
  const parsed = parseHash(hash);
  if (!parsed.ok) return parsed;
  const { ok, ...parts } = parsed;
  const trimmed = hash.trim();
  const computed = await new Promise<string>((resolve, reject) => {
    bcrypt.hash(
      password,
      trimmed.slice(0, 29),
      (error, result) => (error || result === undefined ? reject(error ?? new Error('No hash')) : resolve(result)),
      onProgress,
    );
  });
  return { ok, match: constantTimeEqual(computed, trimmed), hash: parts };
}

function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length && i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A duration for people: "45 ms", "1.3 s" or "12 s". */
export function formatDuration(milliseconds: number): string {
  if (milliseconds < 1000) return `${Math.max(1, Math.round(milliseconds))} ms`;
  const seconds = milliseconds / 1000;
  return seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.round(seconds)} s`;
}
