import { bytesToHex } from '@/encoding/utf8';

import { aesCbcDecrypt, aesCbcEncrypt, aesGcmDecrypt, aesGcmEncrypt } from './aes';
import * as platform from './aes-platform';
import { hexToBytes } from './hash';

// In tests, aes-platform.ts is replaced by __mocks__/aes-platform.ts (Node's AES, see jest.setup.ts): these
// vectors check that stand-in and the wrappers in aes.ts. On the device the same calls reach CryptoKit and CommonCrypto.

const hex = (bytes: Uint8Array) => bytesToHex(bytes, '');

// Test cases 13 and 16 of McGrew and Viega, "The Galois/Counter Mode of Operation (GCM)",
// the AES-256 vectors NIST's GCM specification refers to.
const CASE_16 = {
  key: 'feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308',
  nonce: 'cafebabefacedbaddecaf888',
  aad: 'feedfacedeadbeeffeedfacedeadbeefabaddad2',
  plaintext:
    'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a72' +
    '1c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39',
  ciphertext:
    '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa' +
    '8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662',
  tag: '76fc6ece0f4e1768cddf8853bb2d551b',
};

describe('aesGcmEncrypt', () => {
  it('matches test case 13: an empty message under a zero key', async () => {
    const sealed = await aesGcmEncrypt(new Uint8Array(32), new Uint8Array(12), new Uint8Array(0));
    expect(hex(sealed)).toBe('530f8afbc74536b9a963b4f1c4cb738b');
  });

  it('matches test case 16, with additional data', async () => {
    const sealed = await aesGcmEncrypt(
      hexToBytes(CASE_16.key),
      hexToBytes(CASE_16.nonce),
      hexToBytes(CASE_16.plaintext),
      hexToBytes(CASE_16.aad),
    );
    expect(hex(sealed)).toBe(CASE_16.ciphertext + CASE_16.tag);
  });
});

describe('aesGcmDecrypt', () => {
  const key = hexToBytes(CASE_16.key);
  const nonce = hexToBytes(CASE_16.nonce);
  const aad = hexToBytes(CASE_16.aad);
  const sealed = hexToBytes(CASE_16.ciphertext + CASE_16.tag);

  it('opens test case 16', async () => {
    expect(hex((await aesGcmDecrypt(key, nonce, sealed, aad))!)).toBe(CASE_16.plaintext);
  });

  it('returns null for a changed ciphertext, tag, nonce, key or additional data', async () => {
    const flip = (bytes: Uint8Array, index: number) => {
      const copy = bytes.slice();
      copy[index] ^= 1;
      return copy;
    };
    expect(await aesGcmDecrypt(key, nonce, flip(sealed, 0), aad)).toBeNull();
    expect(await aesGcmDecrypt(key, nonce, flip(sealed, sealed.length - 1), aad)).toBeNull();
    expect(await aesGcmDecrypt(key, flip(nonce, 3), sealed, aad)).toBeNull();
    expect(await aesGcmDecrypt(flip(key, 31), nonce, sealed, aad)).toBeNull();
    expect(await aesGcmDecrypt(key, nonce, sealed, flip(aad, 0))).toBeNull();
    expect(await aesGcmDecrypt(key, nonce, sealed)).toBeNull();
  });

  it('returns null for input shorter than a tag', async () => {
    expect(await aesGcmDecrypt(key, nonce, new Uint8Array(15))).toBeNull();
  });
});

describe('AES-CBC', () => {
  // NIST SP 800-38A, F.2.5 (CBC-AES256.Encrypt), first block. PKCS#7 adds a block of padding.
  const key = hexToBytes('603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4');
  const iv = hexToBytes('000102030405060708090a0b0c0d0e0f');
  const block = hexToBytes('6bc1bee22e409f96e93d7e117393172a');

  it('matches NIST SP 800-38A for the first block', async () => {
    expect(hex((await aesCbcEncrypt(key, iv, block)).slice(0, 16))).toBe('f58c4c04d6e5f1ba779eabfb5f7bfbd6');
  });

  it('round-trips with padding', async () => {
    const sealed = await aesCbcEncrypt(key, iv, block);
    expect(sealed.length).toBe(32);
    expect(hex((await aesCbcDecrypt(key, iv, sealed))!)).toBe(hex(block));
  });

  it('returns null for a length that is not whole blocks', async () => {
    expect(await aesCbcDecrypt(key, iv, new Uint8Array(15))).toBeNull();
    expect(await aesCbcDecrypt(key, iv, new Uint8Array(0))).toBeNull();
  });
});

describe('a build without AES-CBC, such as Expo Go', () => {
  afterEach(() => jest.restoreAllMocks());

  it('throws, so a missing module is not reported as a wrong passphrase', async () => {
    jest.replaceProperty(platform, 'cbcAvailable', false);
    await expect(aesCbcDecrypt(new Uint8Array(32), new Uint8Array(16), new Uint8Array(16))).rejects.toThrow(
      platform.CBC_UNAVAILABLE,
    );
  });
});
