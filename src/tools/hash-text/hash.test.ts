/// <reference types="node" />

import { createHash } from 'node:crypto';

import {
  bytesToBase64,
  DIGEST_BYTES,
  formatDigest,
  HASH_ALGORITHMS,
  digestText,
  hexToBytes,
  type DigestHex,
  type HashAlgorithm,
} from './hash';

const NODE_NAMES: Record<HashAlgorithm, string> = {
  MD5: 'md5',
  'SHA-1': 'sha1',
  'SHA-256': 'sha256',
  'SHA-384': 'sha384',
  'SHA-512': 'sha512',
};

/** The app hashes on the device; Node's implementation stands in for it here. */
const nodeDigest: DigestHex = async (algorithm, text) =>
  createHash(NODE_NAMES[algorithm]).update(text, 'utf8').digest('hex');

async function digestsOf(text: string): Promise<Record<string, string>> {
  const results = await digestText(text, nodeDigest);
  return Object.fromEntries(results.map((result) => [result.algorithm, result.value]));
}

describe('digestText', () => {
  it('returns one digest per algorithm, in listing order', async () => {
    const results = await digestText('abc', nodeDigest);
    expect(results.map((result) => result.algorithm)).toEqual(HASH_ALGORITHMS);
  });

  it('matches the published test vectors for "abc"', async () => {
    const digests = await digestsOf('abc');
    expect(digests.MD5).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(digests['SHA-1']).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(digests['SHA-256']).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(digests['SHA-384']).toBe(
      'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed' +
        '8086072ba1e7cc2358baeca134c825a7',
    );
    expect(digests['SHA-512']).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a' +
        '2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    );
  });

  it('hashes the empty string', async () => {
    const digests = await digestsOf('');
    expect(digests.MD5).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(digests['SHA-256']).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('hashes the UTF-8 bytes of non-ASCII text', async () => {
    // "é" is the two bytes c3 a9 in UTF-8.
    const digests = await digestsOf('é');
    const expected = createHash('sha256').update(Buffer.from([0xc3, 0xa9])).digest('hex');
    expect(digests['SHA-256']).toBe(expected);
  });

  it('rejects a digest of the wrong length', async () => {
    const short: DigestHex = async () => 'abcd';
    await expect(digestText('abc', short)).rejects.toThrow('MD5 returned 2 bytes');
  });

  it('knows the length of every digest', async () => {
    const results = await digestText('abc', nodeDigest);
    for (const result of results) {
      expect(result.value).toHaveLength(DIGEST_BYTES[result.algorithm] * 2);
    }
  });
});

describe('hexToBytes', () => {
  it('reads both cases', () => {
    expect(Array.from(hexToBytes('00ff7Fa0'))).toEqual([0x00, 0xff, 0x7f, 0xa0]);
  });

  it('reads an empty string', () => {
    expect(hexToBytes('')).toHaveLength(0);
  });

  it('rejects an odd length or a non-hex digit', () => {
    expect(() => hexToBytes('abc')).toThrow();
    expect(() => hexToBytes('zz')).toThrow();
  });
});

describe('bytesToBase64', () => {
  it('matches the RFC 4648 test vectors', () => {
    const encode = (text: string) => bytesToBase64(new TextEncoder().encode(text));
    expect(encode('')).toBe('');
    expect(encode('f')).toBe('Zg==');
    expect(encode('fo')).toBe('Zm8=');
    expect(encode('foo')).toBe('Zm9v');
    expect(encode('foob')).toBe('Zm9vYg==');
    expect(encode('fooba')).toBe('Zm9vYmE=');
    expect(encode('foobar')).toBe('Zm9vYmFy');
  });

  it('agrees with Node for every byte value', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });
});

describe('formatDigest', () => {
  const hex = '900150983cd24fb0d6963f7d28e17f72';

  it('writes lowercase or uppercase hex', () => {
    expect(formatDigest(hex.toUpperCase(), 'hex')).toBe(hex);
    expect(formatDigest(hex, 'hex-upper')).toBe('900150983CD24FB0D6963F7D28E17F72');
  });

  it('writes Base64 of the digest bytes', () => {
    expect(formatDigest(hex, 'base64')).toBe(Buffer.from(hex, 'hex').toString('base64'));
    expect(formatDigest(hex, 'base64')).toBe('kAFQmDzST7DWlj99KOF/cg==');
  });
});
