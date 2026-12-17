/// <reference types="node" />

import { randomBytes } from 'node:crypto';

import { base64ToBytes, bytesToBase64 } from '@/encoding/base64';

import {
  decryptText,
  DEFAULT_ITERATIONS,
  encryptText,
  inspect,
  STRONG_ITERATIONS,
  WRONG_PASSPHRASE,
  WRONG_PASSPHRASE_OPENSSL,
} from './text-encryption';

/** The app uses the device's secure random source; Node's stands in for it here. */
const random = (count: number) => new Uint8Array(randomBytes(count));

/** Few iterations keep the tests fast. The count is stored in the text, so any count decrypts. */
const FAST = { format: 'app', iterations: 1000, random } as const;

function bytesOf(encrypted: string): Uint8Array {
  const decoded = base64ToBytes(encrypted);
  if (!decoded.ok) throw new Error(decoded.error);
  return decoded.bytes;
}

describe('the app format', () => {
  it('round-trips text, including emoji and line breaks', async () => {
    const text = 'Caf\u00e9 \u2615\nsecond line \u{1F511}';
    const encrypted = await encryptText(text, 'correct horse', FAST);
    expect(await decryptText(encrypted, 'correct horse')).toEqual({ ok: true, text, format: 'app', iterations: 1000 });
  });

  it('round-trips an empty text and a non-ASCII passphrase', async () => {
    const encrypted = await encryptText('', 'p\u00e4ss \u{1F512}', FAST);
    expect(await decryptText(encrypted, 'p\u00e4ss \u{1F512}')).toMatchObject({ ok: true, text: '' });
  });

  it('uses 100,000 iterations by default and lays out the header as documented', async () => {
    const encrypted = await encryptText('hi', 'pw', { format: 'app', random });
    const bytes = bytesOf(encrypted);
    expect(DEFAULT_ITERATIONS).toBe(100000);
    expect(bytes[0]).toBe(1);
    expect(Array.from(bytes.slice(1, 5))).toEqual([0x00, 0x01, 0x86, 0xa0]);
    // 33-byte header, 2 bytes of ciphertext, 16-byte tag.
    expect(bytes.length).toBe(33 + 2 + 16);
    expect(inspect(encrypted)).toEqual({ ok: true, format: 'app', iterations: 100000 });
  });

  it('stores a stronger count and decrypts with it', async () => {
    const encrypted = await encryptText('hi', 'pw', { format: 'app', iterations: STRONG_ITERATIONS, random });
    expect(Array.from(bytesOf(encrypted).slice(1, 5))).toEqual([0x00, 0x09, 0x27, 0xc0]);
    expect(await decryptText(encrypted, 'pw')).toMatchObject({ ok: true, text: 'hi', iterations: 600000 });
    // Two runs of 600,000 PBKDF2 rounds in plain JavaScript: a few seconds here, more on a busy CI runner.
  }, 30_000);

  it('gives a different result each time, from a fresh salt and nonce', async () => {
    const first = await encryptText('same', 'pw', FAST);
    const second = await encryptText('same', 'pw', FAST);
    expect(first).not.toBe(second);
    expect(bytesOf(first).slice(5, 33)).not.toEqual(bytesOf(second).slice(5, 33));
  });

  it('decrypts a known string, so the format stays readable', async () => {
    // Made by this code with an all-zero salt and nonce: never do that for real text.
    const encrypted = await encryptText('Hello, world!', 'correct horse', {
      ...FAST,
      random: (count) => new Uint8Array(count),
    });
    expect(encrypted).toBe(KNOWN);
    expect(await decryptText(KNOWN, 'correct horse')).toMatchObject({ ok: true, text: 'Hello, world!' });
  });

  it('refuses a wrong passphrase', async () => {
    const encrypted = await encryptText('secret', 'right', FAST);
    expect(await decryptText(encrypted, 'wrong')).toEqual({ ok: false, error: WRONG_PASSPHRASE });
    expect(await decryptText(encrypted, '')).toEqual({ ok: false, error: WRONG_PASSPHRASE });
  });

  it('refuses text with any byte changed: header, ciphertext or tag', async () => {
    const bytes = bytesOf(await encryptText('secret message', 'pw', FAST));
    // Byte 1 is the high byte of the iteration count; changing it would make the count out of range.
    for (const index of [4, 5, 20, 21, 32, 33, bytes.length - 17, bytes.length - 1]) {
      const changed = bytes.slice();
      changed[index] ^= 0x01;
      expect(await decryptText(bytesToBase64(changed), 'pw')).toEqual({ ok: false, error: WRONG_PASSPHRASE });
    }
  });

  it('refuses text cut short or with an extra byte', async () => {
    const bytes = bytesOf(await encryptText('secret message', 'pw', FAST));
    expect(await decryptText(bytesToBase64(bytes.slice(0, -1)), 'pw')).toEqual({ ok: false, error: WRONG_PASSPHRASE });
    expect(await decryptText(bytesToBase64(bytes.slice(0, 40)), 'pw')).toMatchObject({ ok: false });
    const longer = new Uint8Array(bytes.length + 1);
    longer.set(bytes);
    expect(await decryptText(bytesToBase64(longer), 'pw')).toEqual({ ok: false, error: WRONG_PASSPHRASE });
  });

  it('accepts surrounding whitespace and line breaks', async () => {
    const encrypted = await encryptText('wrapped', 'pw', FAST);
    const wrapped = `  ${encrypted.slice(0, 20)}\n${encrypted.slice(20)}\n`;
    expect(await decryptText(wrapped, 'pw')).toMatchObject({ ok: true, text: 'wrapped' });
  });
});

describe('inspect and errors before the passphrase is needed', () => {
  it('explains text that is not Base64', () => {
    expect(inspect('not base64!')).toMatchObject({ ok: false, error: expect.stringContaining('Not Base64') });
  });

  it('refuses an unknown version', () => {
    expect(inspect(bytesToBase64(new Uint8Array(60).fill(2)))).toMatchObject({
      ok: false,
      error: expect.stringContaining('version'),
    });
  });

  it('refuses an iteration count out of range, without deriving a key', () => {
    const bytes = new Uint8Array(60);
    bytes[0] = 1;
    bytes[1] = 0xff;
    expect(inspect(bytesToBase64(bytes))).toMatchObject({ ok: false, error: expect.stringContaining('out of range') });
    bytes[1] = 0;
    expect(inspect(bytesToBase64(bytes))).toMatchObject({ ok: false, error: expect.stringContaining('out of range') });
  });

  it('refuses text too short to hold a header and tag', () => {
    const bytes = new Uint8Array(48);
    bytes[0] = 1;
    bytes[3] = 0x10;
    expect(inspect(bytesToBase64(bytes))).toMatchObject({ ok: false, error: expect.stringContaining('cut short') });
  });

  it('recognises the OpenSSL format', () => {
    expect(inspect(OPENSSL_HELLO)).toEqual({ ok: true, format: 'openssl' });
  });
});

// Made with LibreSSL 3.3.6:
//   printf 'Hello, world!' | openssl enc -aes-256-cbc -pbkdf2 -a -pass 'pass:correct horse'
const OPENSSL_HELLO = 'U2FsdGVkX18bBZDwVeWCFMFFPsE54XcEc51ju+Bez8A=';

// A UTF-8 line of text, with a trailing line break, encrypted with -a so the Base64 is wrapped:
//   openssl enc -aes-256-cbc -pbkdf2 [-iter 1000] -a -pass 'pass:...' -in line.txt
const OPENSSL_LINE = 'Caf\u00e9 \u2615 \u2014 a longer line of text so that the Base64 output wraps over more than one line.\n';
const OPENSSL_LINE_DEFAULT = [
  'U2FsdGVkX1+StB8zhrRX9yaqGq4qCATgKrBqS0Bxx7N+LQfYv3dRHEUfDLfLYAdT',
  '5+a9siJ7d+fHo1JpD0flFtOyjaJ8Ow8v3EEsvqKpVL+VRLnYkr+hq4NEKCVsV7Yd',
  'qtmVvM64fG/E5jiB1CZaNA==',
].join('\n');
const OPENSSL_LINE_1000 = [
  'U2FsdGVkX18AIOZtxDzPh7v2wuu/itoCF9sk5F83waiAfI/iwdC0qqonG66WQQzD',
  'tpzIWZJFLFeYDol+7hVgaxDbWArz66ezushvtf6zI/3pfj7sQXODTC+KeLiDY+pS',
  'm3QvPiCS7kb2L7m+6jLD9w==',
].join('\n');

describe('the OpenSSL format', () => {
  it('decrypts text made by openssl with the default 10,000 iterations', async () => {
    expect(await decryptText(OPENSSL_HELLO, 'correct horse')).toEqual({
      ok: true,
      text: 'Hello, world!',
      format: 'openssl',
      iterations: 10000,
    });
    expect(await decryptText(OPENSSL_LINE_DEFAULT, 'correct horse')).toMatchObject({ ok: true, text: OPENSSL_LINE });
  });

  it('decrypts text made with -iter', async () => {
    expect(await decryptText(OPENSSL_LINE_1000, 's3cret', 1000)).toMatchObject({ ok: true, text: OPENSSL_LINE });
  });

  it('reports a wrong passphrase or iteration count', async () => {
    expect(await decryptText(OPENSSL_HELLO, 'wrong horse')).toEqual({ ok: false, error: WRONG_PASSPHRASE_OPENSSL });
    expect(await decryptText(OPENSSL_LINE_1000, 's3cret')).toEqual({ ok: false, error: WRONG_PASSPHRASE_OPENSSL });
  });

  it('round-trips, in the layout openssl reads', async () => {
    const encrypted = await encryptText('Hello, world!', 'correct horse', { format: 'openssl', random });
    expect(encrypted.startsWith('U2FsdGVkX1')).toBe(true);
    // "Salted__", 8-byte salt, one 16-byte block.
    expect(bytesOf(encrypted).length).toBe(32);
    expect(await decryptText(encrypted, 'correct horse')).toMatchObject({ ok: true, text: 'Hello, world!' });
  });

  it('round-trips with a custom iteration count', async () => {
    const encrypted = await encryptText('x', 'pw', { format: 'openssl', iterations: 1, random });
    expect(await decryptText(encrypted, 'pw', 1)).toMatchObject({ ok: true, text: 'x' });
  });

  it('refuses text that is not whole blocks', () => {
    const bytes = bytesOf(OPENSSL_HELLO).slice(0, 31);
    expect(inspect(bytesToBase64(bytes))).toMatchObject({ ok: false, error: expect.stringContaining('cut short') });
  });
});

// Checked against Node's own PBKDF2 and AES-GCM, building the same header by hand.
const KNOWN = 'AQAAA+gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAbay/tS8tMQEYnv8FF4m+/xNL7OpZwBEPwCFP+c4=';
