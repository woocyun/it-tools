/// <reference types="node" />

import { createHash } from 'node:crypto';

import type { HashAlgorithm } from '@/crypto/hash';
import { hmacBytes, type DigestBytes } from '@/crypto/hmac';
import type { RandomBytes } from '@/crypto/random';
import { base32ToBytes } from '@/encoding/base32';
import { bytesToHex } from '@/encoding/utf8';

import {
  checkCode,
  codeWindow,
  generateSecret,
  groupCode,
  hotp,
  normalizeSecret,
  parseCounter,
  parsePeriod,
  parseSecret,
  secondsLeft,
  timeStep,
  totp,
  truncate,
  type CodeWindow,
  type OtpAlgorithm,
} from './otp';

const NODE_NAMES: Record<HashAlgorithm, string> = {
  MD5: 'md5',
  'SHA-1': 'sha1',
  'SHA-256': 'sha256',
  'SHA-384': 'sha384',
  'SHA-512': 'sha512',
};

/** The app hashes on the device; Node's implementation stands in for it here. */
const nodeDigest: DigestBytes = async (algorithm, data) =>
  new Uint8Array(createHash(NODE_NAMES[algorithm]).update(data).digest());

const ascii = (text: string) => Uint8Array.from(Buffer.from(text, 'ascii'));

/** The RFC 4226 secret, "12345678901234567890". */
const SECRET_20 = ascii('12345678901234567890');

/** RFC 4226 Appendix D: count, HMAC-SHA-1, truncated value in decimal, HOTP. */
const HOTP_VECTORS: [number, string, number, string][] = [
  [0, 'cc93cf18508d94934c64b65d8ba7667fb7cde4b0', 1284755224, '755224'],
  [1, '75a48a19d4cbe100644e8ac1397eea747a2d33ab', 1094287082, '287082'],
  [2, '0bacb7fa082fef30782211938bc1c5e70416ff44', 137359152, '359152'],
  [3, '66c28227d03a2d5529262ff016a1e6ef76557ece', 1726969429, '969429'],
  [4, 'a904c900a64b35909874b33e61c5938a8e15ed1c', 1640338314, '338314'],
  [5, 'a37e783d7b7233c083d4f62926c7a25f238d0316', 868254676, '254676'],
  [6, 'bc9cd28561042c83f219324d3c607256c03272ae', 1918287922, '287922'],
  [7, 'a4fb960c0bc06e1eabb804e5b397cdc4b45596fa', 82162583, '162583'],
  [8, '1b3c89f65e6c9e883012052823443f048b4332db', 673399871, '399871'],
  [9, '1637409809a679dc698207310c8c7fc07290d9e5', 645520489, '520489'],
];

/**
 * RFC 6238 Appendix B. The table names the 20-byte secret, but the reference
 * code in Appendix A, which produced the table, uses a 32-byte secret for
 * SHA-256 and a 64-byte one for SHA-512.
 */
const TOTP_SECRETS: Record<OtpAlgorithm, Uint8Array> = {
  'SHA-1': SECRET_20,
  'SHA-256': ascii('12345678901234567890123456789012'),
  'SHA-512': ascii('1234567890123456789012345678901234567890123456789012345678901234'),
};

/** Unix time in seconds, T in hex, and the 8-digit TOTP for SHA-1, SHA-256 and SHA-512. */
const TOTP_VECTORS: [number, string, string, string, string][] = [
  [59, '0000000000000001', '94287082', '46119246', '90693936'],
  [1111111109, '00000000023523EC', '07081804', '68084774', '25091201'],
  [1111111111, '00000000023523ED', '14050471', '67062674', '99943326'],
  [1234567890, '000000000273EF07', '89005924', '91819424', '93441116'],
  [2000000000, '0000000003F940AA', '69279037', '90698825', '38618901'],
  [20000000000, '0000000027BC86AA', '65353130', '77737706', '47863826'],
];

describe('hotp', () => {
  it('matches the RFC 4226 Appendix D test values', async () => {
    for (const [count, mac, truncated, code] of HOTP_VECTORS) {
      const counter = Buffer.alloc(8);
      counter.writeBigUInt64BE(BigInt(count));
      const signed = await hmacBytes('SHA-1', SECRET_20, Uint8Array.from(counter), nodeDigest);
      expect(bytesToHex(signed, '')).toBe(mac);
      expect(truncate(signed)).toBe(truncated);
      expect(await hotp(SECRET_20, count, { algorithm: 'SHA-1', digits: 6 }, nodeDigest)).toBe(code);
    }
  });

  it('gives the same codes for the secret written in Base32', async () => {
    const secret = parseSecret('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    if (!secret.ok) throw new Error(secret.error);
    expect(await hotp(secret.key, 0, { algorithm: 'SHA-1', digits: 6 }, nodeDigest)).toBe('755224');
  });

  it('keeps the leading zeros', async () => {
    // RFC 6238's SHA-1 code at 1111111109 starts with a zero.
    const code = await hotp(SECRET_20, 0x23523ec, { algorithm: 'SHA-1', digits: 8 }, nodeDigest);
    expect(code).toBe('07081804');
    expect(await hotp(SECRET_20, 0x23523ec, { algorithm: 'SHA-1', digits: 6 }, nodeDigest)).toBe('081804');
  });

  it('writes counters past 32 bits in full', async () => {
    const counter = 2 ** 32 + 5;
    const big = Buffer.alloc(8);
    big.writeBigUInt64BE(BigInt(counter));
    const mac = await hmacBytes('SHA-1', SECRET_20, Uint8Array.from(big), nodeDigest);
    const expected = String(truncate(mac) % 1e6).padStart(6, '0');
    expect(await hotp(SECRET_20, counter, { algorithm: 'SHA-1', digits: 6 }, nodeDigest)).toBe(expected);
    expect(await hotp(SECRET_20, Number.MAX_SAFE_INTEGER, { algorithm: 'SHA-1', digits: 6 }, nodeDigest)).toMatch(
      /^\d{6}$/,
    );
  });

  it('rejects a counter that is negative, fractional or too large', async () => {
    const options = { algorithm: 'SHA-1', digits: 6 } as const;
    await expect(hotp(SECRET_20, -1, options, nodeDigest)).rejects.toThrow('Invalid counter: -1');
    await expect(hotp(SECRET_20, 1.5, options, nodeDigest)).rejects.toThrow('Invalid counter: 1.5');
    await expect(hotp(SECRET_20, 2 ** 53, options, nodeDigest)).rejects.toThrow('Invalid counter');
  });
});

describe('totp', () => {
  it('matches the RFC 6238 Appendix B test values for all three algorithms', async () => {
    const algorithms: OtpAlgorithm[] = ['SHA-1', 'SHA-256', 'SHA-512'];
    for (const [seconds, step, ...codes] of TOTP_VECTORS) {
      expect(timeStep(seconds * 1000, 30)).toBe(parseInt(step, 16));
      for (const [index, algorithm] of algorithms.entries()) {
        const code = await totp(TOTP_SECRETS[algorithm], seconds * 1000, 30, { algorithm, digits: 8 }, nodeDigest);
        expect([seconds, algorithm, code]).toEqual([seconds, algorithm, codes[index]]);
      }
    }
  });

  it('keeps a code for the whole period and changes it on the boundary', async () => {
    const options = { algorithm: 'SHA-1', digits: 8 } as const;
    const at = (ms: number) => totp(SECRET_20, ms, 30, options, nodeDigest);
    expect(await at(30_000)).toBe('94287082');
    expect(await at(59_999)).toBe('94287082');
    expect(await at(60_000)).not.toBe('94287082');
    expect(await at(29_999)).toBe(await hotp(SECRET_20, 0, options, nodeDigest));
  });

  it('uses the period it is given', async () => {
    const options = { algorithm: 'SHA-1', digits: 6 } as const;
    expect(await totp(SECRET_20, 120_000, 60, options, nodeDigest)).toBe(
      await hotp(SECRET_20, 2, options, nodeDigest),
    );
  });
});

describe('timeStep and secondsLeft', () => {
  it('counts steps from the Unix epoch', () => {
    expect(timeStep(0, 30)).toBe(0);
    expect(timeStep(29_999, 30)).toBe(0);
    expect(timeStep(30_000, 30)).toBe(1);
    expect(timeStep(1_111_111_109_000, 30)).toBe(0x23523ec);
    expect(timeStep(90_000, 60)).toBe(1);
  });

  it('counts down from the period to 1', () => {
    expect(secondsLeft(0, 30)).toBe(30);
    expect(secondsLeft(999, 30)).toBe(30);
    expect(secondsLeft(1_000, 30)).toBe(29);
    expect(secondsLeft(29_999, 30)).toBe(1);
    expect(secondsLeft(30_000, 30)).toBe(30);
    expect(secondsLeft(1_111_111_109_000, 30)).toBe(1);
  });
});

describe('codeWindow', () => {
  it('returns the codes before, at and after a counter', async () => {
    const options = { algorithm: 'SHA-1', digits: 6 } as const;
    expect(await codeWindow(SECRET_20, 1, options, nodeDigest)).toEqual({
      previous: '755224',
      current: '287082',
      next: '359152',
    });
  });

  it('has no code before counter 0', async () => {
    const options = { algorithm: 'SHA-1', digits: 6 } as const;
    expect(await codeWindow(SECRET_20, 0, options, nodeDigest)).toEqual({
      previous: null,
      current: '755224',
      next: '287082',
    });
  });
});

describe('checkCode', () => {
  const window: CodeWindow = { previous: '755224', current: '287082', next: '359152' };

  it('finds the current code and the ones a step before and after', () => {
    expect(checkCode('287082', window, 6)).toEqual({ kind: 'match', offset: 0 });
    expect(checkCode('755224', window, 6)).toEqual({ kind: 'match', offset: -1 });
    expect(checkCode('359152', window, 6)).toEqual({ kind: 'match', offset: 1 });
    expect(checkCode('969429', window, 6)).toEqual({ kind: 'no-match' });
  });

  it('ignores spaces, as in a code shown in two groups', () => {
    expect(checkCode(' 287 082 ', window, 6)).toEqual({ kind: 'match', offset: 0 });
  });

  it('matches nothing before counter 0', () => {
    expect(checkCode('755224', { ...window, previous: null }, 6)).toEqual({ kind: 'no-match' });
  });

  it('says nothing about an empty field', () => {
    expect(checkCode('', window, 6)).toEqual({ kind: 'empty' });
    expect(checkCode('   ', window, 6)).toEqual({ kind: 'empty' });
  });

  it('explains a code that cannot match', () => {
    expect(checkCode('28708a', window, 6)).toEqual({ kind: 'invalid', message: 'A code is made of digits only.' });
    expect(checkCode('28708', window, 6)).toEqual({
      kind: 'invalid',
      message: 'This code has 5 digits; the settings give 6.',
    });
    expect(checkCode('287082', window, 8)).toEqual({
      kind: 'invalid',
      message: 'This code has 6 digits; the settings give 8.',
    });
  });
});

describe('parseSecret', () => {
  it('reads Base32 in any case, with spaces and with or without padding', () => {
    for (const text of [
      'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      'gezdgnbvgy3tqojqgezdgnbvgy3tqojq',
      'gezd gnbv gy3t qojq gezd gnbv gy3t qojq',
    ]) {
      const secret = parseSecret(text);
      if (!secret.ok) throw new Error(secret.error);
      expect(Buffer.from(secret.key).toString('ascii')).toBe('12345678901234567890');
      expect(secret.note).toBe('160-bit secret (20 bytes).');
    }
    const padded = parseSecret('MZXW6YQ=');
    const unpadded = parseSecret('mzxw6yq');
    expect(padded.ok && Array.from(padded.key)).toEqual(Array.from(ascii('foob')));
    expect(unpadded.ok && Array.from(unpadded.key)).toEqual(Array.from(ascii('foob')));
  });

  it('notes a secret shorter than 128 bits', () => {
    const secret = parseSecret('JBSWY3DPEHPK3PXP');
    expect(secret).toMatchObject({ ok: true, note: '80-bit secret (10 bytes). RFC 4226 asks for at least 128 bits.' });
    expect(parseSecret('MY')).toMatchObject({ ok: true, note: '8-bit secret (1 byte). RFC 4226 asks for at least 128 bits.' });
  });

  it('gives a short message for an empty or invalid secret', () => {
    expect(parseSecret('')).toEqual({ ok: false, error: 'Enter a Base32 secret, or generate one.' });
    expect(parseSecret('   ')).toEqual({ ok: false, error: 'Enter a Base32 secret, or generate one.' });
    expect(parseSecret('JBSWY3DP1')).toEqual({ ok: false, error: 'Not Base32: "1" at position 9.' });
    expect(parseSecret('JBSWY3DPE')).toEqual({
      ok: false,
      error: 'Not Base32: the length is one character too long or too short.',
    });
    expect(parseSecret('==')).toEqual({ ok: false, error: 'Not Base32: the "=" padding at the end is wrong.' });
  });
});

describe('normalizeSecret', () => {
  it('writes uppercase Base32 with no spaces or padding', () => {
    expect(normalizeSecret(' mzxw 6yq= ')).toBe('MZXW6YQ');
  });
});

describe('generateSecret', () => {
  it('encodes 160 random bits as 32 Base32 characters', () => {
    const counting: RandomBytes = (count) => Uint8Array.from({ length: count }, (_, index) => index);
    const secret = generateSecret(counting);
    expect(secret).toHaveLength(32);
    const decoded = base32ToBytes(secret);
    expect(decoded.ok && Array.from(decoded.bytes)).toEqual(Array.from({ length: 20 }, (_, index) => index));
  });

  it('takes another length', () => {
    const zeros: RandomBytes = (count) => new Uint8Array(count);
    expect(generateSecret(zeros, 10)).toBe('AAAAAAAAAAAAAAAA');
  });

  it('refuses a random source that returns too few bytes', () => {
    expect(() => generateSecret(() => new Uint8Array(4))).toThrow('returned 4 bytes, not 20');
  });
});

describe('groupCode', () => {
  it('splits a code into two groups', () => {
    expect(groupCode('755224')).toBe('755 224');
    expect(groupCode('94287082')).toBe('9428 7082');
  });
});

describe('parsePeriod', () => {
  it('reads whole seconds from 1 to an hour', () => {
    expect(parsePeriod('30')).toEqual({ ok: true, value: 30 });
    expect(parsePeriod(' 1 ')).toEqual({ ok: true, value: 1 });
    expect(parsePeriod('3600')).toEqual({ ok: true, value: 3600 });
  });

  it('rejects anything else', () => {
    expect(parsePeriod('0')).toEqual({ ok: false, error: 'The period is from 1 to 3600 seconds.' });
    expect(parsePeriod('3601')).toEqual({ ok: false, error: 'The period is from 1 to 3600 seconds.' });
    expect(parsePeriod('')).toEqual({ ok: false, error: 'The period is a whole number of seconds.' });
    expect(parsePeriod('1.5')).toEqual({ ok: false, error: 'The period is a whole number of seconds.' });
    expect(parsePeriod('-30')).toEqual({ ok: false, error: 'The period is a whole number of seconds.' });
  });
});

describe('parseCounter', () => {
  it('reads whole numbers from 0 to 2^53 - 1', () => {
    expect(parseCounter('0')).toEqual({ ok: true, value: 0 });
    expect(parseCounter('9007199254740991')).toEqual({ ok: true, value: Number.MAX_SAFE_INTEGER });
  });

  it('rejects anything else', () => {
    expect(parseCounter('')).toEqual({ ok: false, error: 'The counter is a whole number from 0.' });
    expect(parseCounter('-1')).toEqual({ ok: false, error: 'The counter is a whole number from 0.' });
    expect(parseCounter('9007199254740992')).toEqual({ ok: false, error: 'The counter is at most 9007199254740991.' });
  });
});
