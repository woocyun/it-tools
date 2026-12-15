/// <reference types="node" />

import { createHash, createHmac } from 'node:crypto';

import { bytesToHex } from '@/encoding/utf8';

import { DIGEST_BYTES, HASH_ALGORITHMS, type HashAlgorithm } from '../hash-text/hash';
import { BLOCK_BYTES, hmacBytes, hmacText, type DigestBytes } from './hmac';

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

/** Node's own HMAC, to compare against where no vector is published. */
function nodeHmac(algorithm: HashAlgorithm, key: Uint8Array | string, message: Uint8Array | string): string {
  return createHmac(NODE_NAMES[algorithm], key).update(message).digest('hex');
}

const ascii = (text: string) => Uint8Array.from(Buffer.from(text, 'ascii'));
const repeat = (byte: number, count: number) => new Uint8Array(count).fill(byte);

type Vector = {
  name: string;
  key: Uint8Array;
  message: Uint8Array;
  expected: Partial<Record<HashAlgorithm, string>>;
};

/** RFC 2202 (MD5, SHA-1) and RFC 4231 (SHA-2) share most of their test cases. */
const VECTORS: Vector[] = [
  {
    name: 'case 1: "Hi There", MD5 key',
    key: repeat(0x0b, 16),
    message: ascii('Hi There'),
    expected: { MD5: '9294727a3638bb1c13f48ef8158bfc9d' },
  },
  {
    name: 'case 1: "Hi There"',
    key: repeat(0x0b, 20),
    message: ascii('Hi There'),
    expected: {
      'SHA-1': 'b617318655057264e28bc0b6fb378c8ef146be00',
      'SHA-256': 'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
      'SHA-384':
        'afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59c' +
        'faea9ea9076ede7f4af152e8b2fa9cb6',
      'SHA-512':
        '87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cde' +
        'daa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854',
    },
  },
  {
    name: 'case 2: a key shorter than the digest',
    key: ascii('Jefe'),
    message: ascii('what do ya want for nothing?'),
    expected: {
      MD5: '750c783e6ab0b503eaa86e310a5db738',
      'SHA-1': 'effcdf6ae5eb2fa2d27416d5f184df9c259a7c79',
      'SHA-256': '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
      'SHA-384':
        'af45d2e376484031617f78d2b58a6b1b9c7ef464f5a01b47e42ec3736322445e' +
        '8e2240ca5e69e2c78b3239ecfab21649',
      'SHA-512':
        '164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea250554' +
        '9758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737',
    },
  },
  {
    name: 'case 3: binary key and message, MD5 key',
    key: repeat(0xaa, 16),
    message: repeat(0xdd, 50),
    expected: { MD5: '56be34521d144c88dbb8c733f0e8b3f6' },
  },
  {
    name: 'case 3: binary key and message',
    key: repeat(0xaa, 20),
    message: repeat(0xdd, 50),
    expected: {
      'SHA-1': '125d7342b9ac11cd91a39af48aa17b4f63f175d3',
      'SHA-256': '773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe',
      'SHA-384':
        '88062608d3e6ad8a0aa2ace014c8a86f0aa635d947ac9febe83ef4e55966144b' +
        '2a5ab39dc13814b94e3ab6e101a34f27',
      'SHA-512':
        'fa73b0089d56a284efb0f0756c890be9b1b5dbdd8ee81a3655f83e33b2279d39' +
        'bf3e848279a722c806b485a47e67c807b946a337bee8942674278859e13292fb',
    },
  },
  {
    name: 'case 6: an 80-byte key, longer than the 64-byte block',
    key: repeat(0xaa, 80),
    message: ascii('Test Using Larger Than Block-Size Key - Hash Key First'),
    expected: {
      MD5: '6b1ab7fe4bd7bf8f0b62e6ce61b9d0cd',
      'SHA-1': 'aa4ae5e15272d00e95705637ce8a3b55ed402112',
    },
  },
  {
    name: 'case 7: an 80-byte key and a message longer than a block',
    key: repeat(0xaa, 80),
    message: ascii('Test Using Larger Than Block-Size Key and Larger Than One Block-Size Data'),
    expected: {
      MD5: '6f630fad67cda0ee1fb1f562db3aa53e',
      'SHA-1': 'e8e99d0f45237d786d6bbaa7965c7808bbff1a91',
    },
  },
  {
    name: 'case 6: a 131-byte key, longer than the 128-byte block',
    key: repeat(0xaa, 131),
    message: ascii('Test Using Larger Than Block-Size Key - Hash Key First'),
    expected: {
      'SHA-256': '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
      'SHA-384':
        '4ece084485813e9088d2c63a041bc5b44f9ef1012a2b588f3cd11f05033ac4c6' +
        '0c2ef6ab4030fe8296248df163f44952',
      'SHA-512':
        '80b24263c7c1a3ebb71493c1dd7be8b49b46d1f41b4aeec1121b013783f8f352' +
        '6b56d037e05f2598bd0fd2215d6a1e5295e64f73f63f0aec8b915a985d786598',
    },
  },
  {
    name: 'case 7: a 131-byte key and a message longer than a block',
    key: repeat(0xaa, 131),
    message: ascii(
      'This is a test using a larger than block-size key and a larger than block-size data. ' +
        'The key needs to be hashed before being used by the HMAC algorithm.',
    ),
    expected: {
      'SHA-256': '9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2',
      'SHA-384':
        '6617178e941f020d351e2f254e8fd32c602420feb0b8fb9adccebb82461e99c5' +
        'a678cc31e799176d3860e6110c46523e',
      'SHA-512':
        'e37b6a775dc87dbaa4dfa9f96e5e3ffddebd71f8867289865df5a32d20cdc944' +
        'b6022cac3c4982b10d5eeb55c3e4de15134676fb6de0446065c97440fa8c6a58',
    },
  },
];

describe('hmacBytes', () => {
  describe('matches the RFC 2202 and RFC 4231 test vectors', () => {
    for (const { name, key, message, expected } of VECTORS) {
      for (const algorithm of HASH_ALGORITHMS) {
        const value = expected[algorithm];
        if (value === undefined) continue;
        it(`${algorithm}, ${name}`, async () => {
          expect(bytesToHex(await hmacBytes(algorithm, key, message, nodeDigest), '')).toBe(value);
        });
      }
    }

    it('covers every algorithm with a key longer than its block', () => {
      for (const algorithm of HASH_ALGORITHMS) {
        const covered = VECTORS.some(
          (vector) => vector.expected[algorithm] !== undefined && vector.key.length > BLOCK_BYTES[algorithm],
        );
        expect([algorithm, covered]).toEqual([algorithm, true]);
      }
    });
  });

  it('returns a MAC as long as the digest', async () => {
    for (const algorithm of HASH_ALGORITHMS) {
      const mac = await hmacBytes(algorithm, ascii('key'), ascii('message'), nodeDigest);
      expect(mac).toHaveLength(DIGEST_BYTES[algorithm]);
    }
  });

  it('hashes a key only when it is longer than the block', async () => {
    const message = ascii('message');
    for (const algorithm of HASH_ALGORITHMS) {
      const block = BLOCK_BYTES[algorithm];
      for (const length of [block - 1, block, block + 1]) {
        const key = repeat(0x61, length);
        const mac = await hmacBytes(algorithm, key, message, nodeDigest);
        expect(bytesToHex(mac, '')).toBe(nodeHmac(algorithm, key, message));
      }
    }
  });

  it('leaves the key and message untouched', async () => {
    const key = ascii('key');
    const message = ascii('message');
    await hmacBytes('SHA-256', key, message, nodeDigest);
    expect(key).toEqual(ascii('key'));
    expect(message).toEqual(ascii('message'));
  });

  it('rejects a digest of the wrong length', async () => {
    const short: DigestBytes = async () => new Uint8Array(2);
    await expect(hmacBytes('MD5', ascii('key'), ascii('message'), short)).rejects.toThrow(
      'MD5 returned 2 bytes',
    );
  });
});

describe('hmacText', () => {
  it('returns lowercase hex', async () => {
    const mac = await hmacText('SHA-256', 'key', 'The quick brown fox jumps over the lazy dog', nodeDigest);
    expect(mac).toBe('f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  });

  it('matches RFC 4231 case 2 for a text key and message', async () => {
    const mac = await hmacText('SHA-256', 'Jefe', 'what do ya want for nothing?', nodeDigest);
    expect(mac).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
  });

  it('signs an empty message', async () => {
    expect(await hmacText('MD5', 'key', '', nodeDigest)).toBe('63530468a04e386459855da0063b6596');
    expect(await hmacText('SHA-1', 'key', '', nodeDigest)).toBe('f42bb0eeb018ebbd4597ae7213711ec60760843f');
    expect(await hmacText('SHA-256', 'key', '', nodeDigest)).toBe(
      '5d5d139563c95b5967b9bd9a8c9b233a9dedb45072794cd232dc1b74832607d0',
    );
    for (const algorithm of HASH_ALGORITHMS) {
      expect(await hmacText(algorithm, 'key', '', nodeDigest)).toBe(nodeHmac(algorithm, 'key', ''));
    }
  });

  it('accepts an empty key', async () => {
    expect(await hmacText('SHA-256', '', '', nodeDigest)).toBe(
      'b613679a0814d9ec772f95d778c35fc5ff1697c493715653c6c712144292c5ad',
    );
    for (const algorithm of HASH_ALGORITHMS) {
      expect(await hmacText(algorithm, '', 'message', nodeDigest)).toBe(nodeHmac(algorithm, '', 'message'));
    }
  });

  it('uses the UTF-8 bytes of a non-ASCII key and message', async () => {
    const key = 'clé secrète 🔑';
    const message = 'héllo wörld ✓';
    expect(await hmacText('SHA-256', key, message, nodeDigest)).toBe(
      '3f18281a974196a24f46fc84a97d5e9c804f68770e31cceba335c2a0aab369ba',
    );
    // The same bytes, spelled out: "é" is c3 a9, "🔑" is f0 9f 94 91, "✓" is e2 9c 93.
    const keyBytes = Buffer.from('636cc3a92073656372c3a8746520f09f9491', 'hex');
    const messageBytes = Buffer.from('68c3a96c6c6f2077c3b6726c6420e29c93', 'hex');
    for (const algorithm of HASH_ALGORITHMS) {
      expect(await hmacText(algorithm, key, message, nodeDigest)).toBe(
        nodeHmac(algorithm, keyBytes, messageBytes),
      );
    }
  });

  it('hashes a text key longer than the block', async () => {
    const key = 'k'.repeat(200);
    expect(await hmacText('SHA-256', key, 'message', nodeDigest)).toBe(
      '3badf82b9f5273bc369d6a02e72487c74a31bff445000fec40fe0cee65c08bf2',
    );
    expect(await hmacText('SHA-512', key, 'message', nodeDigest)).toBe(nodeHmac('SHA-512', key, 'message'));
  });
});
