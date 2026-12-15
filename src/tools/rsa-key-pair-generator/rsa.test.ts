/// <reference types="node" />

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { bigIntToBytes, bitLength, gcd } from '@/crypto/bigint';
import type { DigestBytes } from '@/crypto/hmac';
import { CancelledError, isProbablePrime } from '@/crypto/prime';
import type { RandomBytes } from '@/crypto/random';

import {
  cleanComment,
  fingerprintLine,
  opensshFingerprint,
  opensshPublicKey,
  pkcs1PrivateKeyDer,
  privateKeyPem,
  publicKeyPem,
} from './formats';
import { generateRsaKey, passesPairwiseTest, PUBLIC_EXPONENT, type RsaPrivateKey, type RsaProgress } from './rsa';

/** A repeatable random source for tests: SHA-256 of a seed and a counter. */
function seeded(seed: string): RandomBytes {
  let counter = 0;
  let pool: Buffer = Buffer.alloc(0);
  return (count) => {
    while (pool.length < count) {
      pool = Buffer.concat([pool, createHash('sha256').update(`${seed}:${counter++}`).digest()]);
    }
    const bytes = Uint8Array.from(pool.subarray(0, count));
    pool = pool.subarray(count);
    return bytes;
  };
}

/** The app hashes on the device; Node's implementation stands in for it here. */
const nodeDigest: DigestBytes = async (algorithm, data) =>
  new Uint8Array(createHash(algorithm.replace('-', '').toLowerCase()).update(data).digest());

const noPause = { pause: async () => {}, isCancelled: () => false };

const keys = new Map<number, RsaPrivateKey>();

async function keyOf(bits: number): Promise<RsaPrivateKey> {
  let key = keys.get(bits);
  if (!key) {
    key = await generateRsaKey(bits, { randomBytes: seeded(`key-${bits}`), ...noPause });
    keys.set(bits, key);
  }
  return key;
}

const hasSshKeygen = spawnSync('ssh-keygen', ['-?'], { stdio: 'ignore' }).error === undefined;

describe('generateRsaKey', () => {
  it.each([512, 1024, 2048])('makes a sound %i-bit key', async (bits) => {
    const key = await keyOf(bits);
    const random = seeded('check');
    expect(key.bits).toBe(bits);
    expect(bitLength(key.n)).toBe(bits);
    expect(bitLength(key.p)).toBe(bits / 2);
    expect(bitLength(key.q)).toBe(bits / 2);
    expect(key.p > key.q).toBe(true);
    expect(key.p - key.q > 1n << BigInt(bits / 2 - 100)).toBe(true);
    expect(isProbablePrime(key.p, random)).toBe(true);
    expect(isProbablePrime(key.q, random)).toBe(true);
    expect(key.e).toBe(PUBLIC_EXPONENT);
    expect(gcd(key.e, key.p - 1n)).toBe(1n);
    expect(gcd(key.e, key.q - 1n)).toBe(1n);
    expect(key.d > 1n << BigInt(bits / 2)).toBe(true);
    // d is the inverse modulo lcm(p - 1, q - 1), so it is below it.
    const lambda = ((key.p - 1n) * (key.q - 1n)) / gcd(key.p - 1n, key.q - 1n);
    expect(key.d < lambda).toBe(true);
    expect(passesPairwiseTest(key)).toBe(true);
  });

  it('reports progress for both primes', async () => {
    const progress: RsaProgress[] = [];
    await generateRsaKey(512, {
      randomBytes: seeded('progress'),
      ...noPause,
      onProgress: (step) => progress.push(step),
    });
    expect(progress[0]).toEqual({ prime: 1, candidates: 1 });
    expect(progress[progress.length - 1].prime).toBe(2);
    expect(progress.map((step) => step.candidates)).toEqual(progress.map((_, index) => index + 1));
  });

  it('can be cancelled', async () => {
    let pauses = 0;
    const generation = generateRsaKey(2048, {
      randomBytes: seeded('cancel'),
      pause: async () => {
        pauses++;
      },
      isCancelled: () => pauses >= 3,
    });
    await expect(generation).rejects.toBeInstanceOf(CancelledError);
    expect(pauses).toBe(3);
  });

  it('rejects an odd or tiny size', async () => {
    await expect(generateRsaKey(2047, { randomBytes: seeded('x'), ...noPause })).rejects.toThrow('Invalid key size');
    await expect(generateRsaKey(128, { randomBytes: seeded('x'), ...noPause })).rejects.toThrow('Invalid key size');
  });

  it('fails the self-test of a broken key', async () => {
    const key = await keyOf(512);
    expect(passesPairwiseTest({ ...key, dp: key.dp + 1n })).toBe(false);
    expect(passesPairwiseTest({ ...key, qInv: key.qInv + 1n })).toBe(false);
  });
});

describe('PEM output, read by Node (OpenSSL)', () => {
  it.each([1024, 2048])('signs with the %i-bit private key and verifies with the public key', async (bits) => {
    const key = await keyOf(bits);
    const privatePem = privateKeyPem(key);
    const publicPem = publicKeyPem(key);
    expect(privatePem).toMatch(/^-----BEGIN PRIVATE KEY-----\n([A-Za-z0-9+/=]{64}\n)+[A-Za-z0-9+/=]{1,64}\n-----END PRIVATE KEY-----\n$/);
    expect(publicPem).toMatch(/^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+-----END PUBLIC KEY-----\n$/);

    const privateKey = createPrivateKey(privatePem);
    const publicKey = createPublicKey(publicPem);
    expect(privateKey.asymmetricKeyType).toBe('rsa');
    expect(privateKey.asymmetricKeyDetails).toEqual({ modulusLength: bits, publicExponent: 65537n });

    const message = Buffer.from('The quick brown fox');
    const signature = sign('sha256', message, privateKey);
    expect(verify('sha256', message, publicKey, signature)).toBe(true);
    expect(verify('sha256', Buffer.from('The quick brown fax'), publicKey, signature)).toBe(false);

    // OpenSSL writes back exactly the same bytes, so every field is in canonical DER.
    expect(privateKey.export({ type: 'pkcs8', format: 'pem' })).toBe(privatePem);
    expect(Buffer.from(privateKey.export({ type: 'pkcs1', format: 'der' }))).toEqual(
      Buffer.from(pkcs1PrivateKeyDer(key)),
    );
    expect(publicKey.export({ type: 'spki', format: 'pem' })).toBe(publicPem);
    expect(createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })).toBe(publicPem);
  });

  it('writes the CRT values OpenSSL reads', async () => {
    const key = await keyOf(1024);
    const jwk = createPrivateKey(privateKeyPem(key)).export({ format: 'jwk' });
    const b64 = (value: bigint) => Buffer.from(bigIntToBytes(value)).toString('base64url');
    expect(jwk.n).toBe(b64(key.n));
    expect(jwk.d).toBe(b64(key.d));
    expect(jwk.p).toBe(b64(key.p));
    expect(jwk.q).toBe(b64(key.q));
    expect(jwk.dp).toBe(b64(key.dp));
    expect(jwk.dq).toBe(b64(key.dq));
    expect(jwk.qi).toBe(b64(key.qInv));
  });
});

describe('OpenSSH output', () => {
  it('writes the public key line with a cleaned comment', async () => {
    const key = await keyOf(1024);
    expect(opensshPublicKey(key, '')).toMatch(/^ssh-rsa AAAAB3NzaC1yc2EAAAADAQAB[A-Za-z0-9+/]+=*$/);
    expect(opensshPublicKey(key, '  me@laptop  ')).toMatch(/ me@laptop$/);
    expect(opensshPublicKey(key, 'two\nlines')).toMatch(/ two lines$/);
  });

  it('matches the fingerprint Node computes from the same key', async () => {
    const key = await keyOf(1024);
    const blob = Buffer.from(opensshPublicKey(key, '').split(' ')[1], 'base64');
    const expected = `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`;
    expect(await opensshFingerprint(key, nodeDigest)).toBe(expected);
  });

  it('formats the ssh-keygen -l line', () => {
    expect(fingerprintLine(2048, 'SHA256:abc', 'me@laptop')).toBe('2048 SHA256:abc me@laptop (RSA)');
    expect(fingerprintLine(2048, 'SHA256:abc', ' ')).toBe('2048 SHA256:abc no comment (RSA)');
  });

  it('cleans comments', () => {
    expect(cleanComment(' a\tb\r\nc  d ')).toBe('a b c d');
  });

  (hasSshKeygen ? it.each([1024, 2048]) : it.skip.each([1024, 2048]))(
    'agrees with ssh-keygen for a %i-bit key',
    async (bits) => {
      const key = await keyOf(bits);
      const folder = mkdtempSync(join(tmpdir(), 'rsa-key-test-'));
      try {
        const publicFile = join(folder, 'id_rsa.pub');
        const comment = 'test key@example';
        writeFileSync(publicFile, `${opensshPublicKey(key, comment)}\n`);
        const printed = execFileSync('ssh-keygen', ['-l', '-E', 'sha256', '-f', publicFile], { encoding: 'utf8' });
        expect(printed.trim()).toBe(fingerprintLine(bits, await opensshFingerprint(key, nodeDigest), comment));

        // ssh-keygen converts the OpenSSH line to the same SubjectPublicKeyInfo PEM.
        const converted = execFileSync('ssh-keygen', ['-e', '-m', 'PKCS8', '-f', publicFile], { encoding: 'utf8' });
        expect(converted).toBe(publicKeyPem(key));

        // And reads the PKCS #8 private key, deriving the same public key from it.
        const privateFile = join(folder, 'id_rsa');
        writeFileSync(privateFile, privateKeyPem(key), { mode: 0o600 });
        const derived = execFileSync('ssh-keygen', ['-y', '-f', privateFile], { encoding: 'utf8' });
        expect(derived.trim().split(' ').slice(0, 2).join(' ')).toBe(opensshPublicKey(key, ''));
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    },
  );
});
