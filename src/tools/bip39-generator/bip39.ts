import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';

import type { RandomBytes } from '@/crypto/random';

import { ENGLISH_WORDLIST_RUNS } from './english-wordlist';

/**
 * BIP39 mnemonic phrases, as specified in
 * https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki, with the English word list only.
 *
 * Entropy of 128 to 256 bits, a multiple of 32, gets a checksum of one bit per 32 bits of entropy:
 * the first bits of its SHA-256. Entropy and checksum together are cut into 11-bit groups, each
 * an index into the 2048-word list.
 */

/** The phrase lengths BIP39 allows, shortest first. */
export const WORD_COUNTS = [12, 15, 18, 21, 24] as const;

export type WordCount = (typeof WORD_COUNTS)[number];

/** The seed's PBKDF2-HMAC-SHA512 iteration count, fixed by BIP39. */
export const SEED_ITERATIONS = 2048;

/** Bytes of entropy behind a phrase of `count` words: 16 for 12 words up to 32 for 24. */
export function entropyBytes(count: WordCount): number {
  return (count / 3) * 4;
}

let words: string[] | null = null;
let indexes: Map<string, number> | null = null;

/** The English word list, split on first use. */
export function wordlist(): readonly string[] {
  words ??= ENGLISH_WORDLIST_RUNS.join(' ').split(' ');
  return words;
}

function indexOf(word: string): number | undefined {
  indexes ??= new Map(wordlist().map((entry, index) => [entry, index]));
  return indexes.get(word);
}

/** The bits of `bytes`, most significant first, as a string of 0s and 1s. */
function bits(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(2).padStart(8, '0')).join('');
}

function checksumBits(entropy: Uint8Array): string {
  return bits(sha256(entropy)).slice(0, (entropy.length * 8) / 32);
}

function isValidEntropyLength(length: number): boolean {
  return length >= 16 && length <= 32 && length % 4 === 0;
}

/** The phrase for `entropy`, of 16, 20, 24, 28 or 32 bytes, as a list of words. */
export function entropyToMnemonic(entropy: Uint8Array): string[] {
  if (!isValidEntropyLength(entropy.length)) {
    throw new Error('Entropy must be 16, 20, 24, 28 or 32 bytes.');
  }
  const all = bits(entropy) + checksumBits(entropy);
  const list = wordlist();
  const result: string[] = [];
  for (let start = 0; start < all.length; start += 11) {
    result.push(list[parseInt(all.slice(start, start + 11), 2)]);
  }
  return result;
}

/** A new phrase of `count` words from `random`, with the entropy it was made from. */
export function generateMnemonic(count: WordCount, random: RandomBytes): { entropy: Uint8Array; words: string[] } {
  const entropy = random(entropyBytes(count));
  if (entropy.length !== entropyBytes(count)) throw new Error('The random source returned the wrong number of bytes.');
  return { entropy, words: entropyToMnemonic(entropy) };
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type EntropyResult = { ok: true; entropy: Uint8Array } | { ok: false; error: string };

/**
 * Reads entropy typed as hexadecimal, in either case. Spaces and a leading 0x are ignored. It must
 * be 32, 40, 48, 56 or 64 digits: 128 to 256 bits in steps of 32.
 */
export function parseEntropyHex(text: string): EntropyResult {
  const hex = text.replace(/\s+/g, '').replace(/^0x/i, '');
  if (!/^[0-9a-f]*$/i.test(hex)) return { ok: false, error: 'Use hexadecimal digits only: 0 to 9 and a to f.' };
  if (!isValidEntropyLength(hex.length / 2)) {
    return {
      ok: false,
      error: `${hex.length} hex digits: use 32, 40, 48, 56 or 64 (128 to 256 bits) for 12 to 24 words.`,
    };
  }
  const entropy = new Uint8Array(hex.length / 2);
  for (let index = 0; index < entropy.length; index++) {
    entropy[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return { ok: true, entropy };
}

/**
 * Splits a typed phrase into words, NFKD-normalised and lowercase. Spaces, new lines, digits and ASCII
 * punctuation all separate words, so a numbered list ("1. abandon 2. ability") and the full stop iOS
 * types for a double space are read as plain words.
 */
export function normaliseWords(text: string): string[] {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .split(/[\s0-9!-/:-@[-`{-~]+/)
    .filter(Boolean);
}

/** Edit distance between two short words: insertions, deletions and substitutions each cost one. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * The list entry most likely meant by `word`, which is not in the list. BIP39 words are unique in
 * their first four letters, so a word whose first four letters start an entry gets that entry.
 * Otherwise the entry with the smallest edit distance wins, the earlier in the list on a tie.
 */
export function suggestWord(word: string): string {
  const list = wordlist();
  if (word.length >= 4) {
    const byPrefix = list.find((entry) => entry.startsWith(word.slice(0, 4)));
    if (byPrefix) return byPrefix;
  }
  let best = list[0];
  let bestDistance = Infinity;
  for (const entry of list) {
    const distance = editDistance(word, entry);
    if (distance < bestDistance) {
      best = entry;
      bestDistance = distance;
    }
  }
  return best;
}

export type UnknownWord = { position: number; word: string; suggestion: string };

export type MnemonicCheck =
  | { ok: true; words: string[]; entropy: Uint8Array }
  | {
      ok: false;
      words: string[];
      /** Words not in the list, with their position counting from 1. */
      unknown: UnknownWord[];
      /** Set when the number of words is not 12, 15, 18, 21 or 24. */
      countError?: string;
      /** Set when every word is known and the count is right, but the checksum does not match. */
      checksumError?: string;
    };

/** Checks a typed phrase and, when it is valid, recovers its entropy. Case and extra spaces do not matter. */
export function checkMnemonic(text: string): MnemonicCheck {
  const typed = normaliseWords(text);
  const unknown: UnknownWord[] = [];
  const found: number[] = [];
  typed.forEach((word, index) => {
    const position = indexOf(word);
    if (position === undefined) unknown.push({ position: index + 1, word, suggestion: suggestWord(word) });
    else found.push(position);
  });
  const countError = (WORD_COUNTS as readonly number[]).includes(typed.length)
    ? undefined
    : `${typed.length === 1 ? '1 word' : `${typed.length} words`}: a phrase has 12, 15, 18, 21 or 24.`;
  if (unknown.length > 0 || countError) return { ok: false, words: typed, unknown, countError };

  const all = found.map((index) => index.toString(2).padStart(11, '0')).join('');
  const checksumLength = all.length / 33;
  const entropyBits = all.slice(0, all.length - checksumLength);
  const entropy = new Uint8Array(entropyBits.length / 8);
  for (let index = 0; index < entropy.length; index++) {
    entropy[index] = parseInt(entropyBits.slice(index * 8, index * 8 + 8), 2);
  }
  if (checksumBits(entropy) !== all.slice(-checksumLength)) {
    return {
      ok: false,
      words: typed,
      unknown,
      checksumError: 'The checksum does not match: a word is wrong or out of place.',
    };
  }
  return { ok: true, words: typed, entropy };
}

/**
 * The 64-byte seed for a phrase and an optional passphrase: PBKDF2-HMAC-SHA512 with 2048
 * iterations, the phrase as password and "mnemonic" plus the passphrase as salt, both NFKD-normalised
 * and UTF-8 encoded. The words are joined by single spaces. BIP39 does not check the phrase here:
 * any text gives a seed, so check it first.
 */
export function mnemonicToSeed(words: readonly string[], passphrase: string): Promise<Uint8Array> {
  const password = utf8ToBytes(words.join(' ').normalize('NFKD'));
  const salt = utf8ToBytes(`mnemonic${passphrase}`.normalize('NFKD'));
  return pbkdf2Async(sha512, password, salt, { c: SEED_ITERATIONS, dkLen: 64, asyncTick: 50 });
}
