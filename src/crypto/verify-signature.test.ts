import { constants, createSign, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

import { derNull, derObjectIdentifier, derSequence } from '@/encoding/der';
import { readElement } from '@/encoding/der-reader';

import { UnsupportedAlgorithmError, digestAlgorithmFor, signatureAlgorithmName, verifySignature, type SignatureHash } from './verify-signature';
import { OID, readAlgorithmIdentifier, readPublicKey, type AlgorithmIdentifier } from './x509';

const message = new TextEncoder().encode('The signed attributes, or any other message');

function keyOf(key: KeyObject) {
  return readPublicKey(readElement(key.export({ type: 'spki', format: 'der' })));
}

function algorithm(oid: string, ...parameters: Uint8Array[]): AlgorithmIdentifier {
  return readAlgorithmIdentifier(readElement(derSequence(derObjectIdentifier(oid), ...parameters)));
}

const NODE_HASH: Record<SignatureHash, string> = { 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-384': 'sha384', 'SHA-512': 'sha512' };

const RSA_WITH: Record<SignatureHash, string> = {
  'SHA-1': '1.2.840.113549.1.1.5',
  'SHA-256': '1.2.840.113549.1.1.11',
  'SHA-384': '1.2.840.113549.1.1.12',
  'SHA-512': '1.2.840.113549.1.1.13',
};

const ECDSA_WITH: Record<SignatureHash, string> = {
  'SHA-1': '1.2.840.10045.4.1',
  'SHA-256': '1.2.840.10045.4.3.2',
  'SHA-384': '1.2.840.10045.4.3.3',
  'SHA-512': '1.2.840.10045.4.3.4',
};

const DIGEST_OID: Record<SignatureHash, string> = {
  'SHA-1': '1.3.14.3.2.26',
  'SHA-256': '2.16.840.1.101.3.4.2.1',
  'SHA-384': '2.16.840.1.101.3.4.2.2',
  'SHA-512': '2.16.840.1.101.3.4.2.3',
};

function tampered(bytes: Uint8Array): Uint8Array {
  const copy = Uint8Array.from(bytes);
  copy[copy.length - 1] ^= 1;
  return copy;
}

/** RSASSA-PSS-params, with [0] hash, [1] MGF1 with the same hash, [2] salt length. */
function pssParameters(hash: SignatureHash, saltLength: number): Uint8Array {
  const hashId = derSequence(derObjectIdentifier(DIGEST_OID[hash]), derNull());
  const explicit = (tag: number, value: Uint8Array) => Uint8Array.of(0xa0 + tag, value.length, ...value);
  return derSequence(
    explicit(0, hashId),
    explicit(1, derSequence(derObjectIdentifier(OID.mgf1), hashId)),
    explicit(2, Uint8Array.of(0x02, 0x01, saltLength)),
  );
}

describe('RSA', () => {
  // 1032 bits: not a whole number of bytes, which exercises the padding edge cases.
  const keys = [1024, 1032, 2048].map((modulusLength) => generateKeyPairSync('rsa', { modulusLength }));

  it.each(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const)('verifies PKCS#1 v1.5 with %s', (hash) => {
    for (const { publicKey, privateKey } of keys) {
      const signature = sign(NODE_HASH[hash], message, privateKey);
      const key = keyOf(publicKey);
      expect(verifySignature({ key, algorithm: algorithm(RSA_WITH[hash], derNull()), digest: 'SHA-256', message, signature })).toBe(true);
      // rsaEncryption alone takes the hash from the signer's digest algorithm.
      expect(verifySignature({ key, algorithm: algorithm(OID.rsaEncryption, derNull()), digest: hash, message, signature })).toBe(true);
      expect(verifySignature({ key, algorithm: algorithm(RSA_WITH[hash]), digest: hash, message: tampered(message), signature })).toBe(false);
      expect(verifySignature({ key, algorithm: algorithm(RSA_WITH[hash]), digest: hash, message, signature: tampered(signature) })).toBe(false);
    }
  });

  it('rejects a signature made with another hash or key', () => {
    const [first, second] = keys;
    const signature = sign('sha256', message, first.privateKey);
    expect(verifySignature({ key: keyOf(first.publicKey), algorithm: algorithm(RSA_WITH['SHA-384']), digest: 'SHA-384', message, signature })).toBe(false);
    expect(verifySignature({ key: keyOf(second.publicKey), algorithm: algorithm(RSA_WITH['SHA-256']), digest: 'SHA-256', message, signature })).toBe(false);
  });

  it.each([
    ['SHA-256', 32],
    ['SHA-256', 0],
    ['SHA-384', 48],
    ['SHA-512', 20],
    ['SHA-1', 20],
  ] as const)('verifies PSS with %s and a %i-byte salt', (hash, saltLength) => {
    for (const { publicKey, privateKey } of keys) {
      const signature = sign(NODE_HASH[hash], message, { key: privateKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength });
      const key = keyOf(publicKey);
      const pss = algorithm(OID.rsassaPss, pssParameters(hash, saltLength));
      expect(verifySignature({ key, algorithm: pss, digest: 'SHA-256', message, signature })).toBe(true);
      expect(verifySignature({ key, algorithm: pss, digest: 'SHA-256', message: tampered(message), signature })).toBe(false);
      const wrongSalt = algorithm(OID.rsassaPss, pssParameters(hash, saltLength + 1));
      expect(verifySignature({ key, algorithm: wrongSalt, digest: 'SHA-256', message, signature })).toBe(false);
    }
  });

  it('uses the RFC 8017 defaults (SHA-1, salt 20) when PSS has no parameters', () => {
    const { publicKey, privateKey } = keys[2];
    const signature = sign('sha1', message, { key: privateKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 20 });
    const pss = algorithm(OID.rsassaPss, derSequence());
    expect(verifySignature({ key: keyOf(publicKey), algorithm: pss, digest: 'SHA-256', message, signature })).toBe(true);
    expect(signatureAlgorithmName(pss)).toBe('RSA-PSS with SHA-1');
  });
});

describe('ECDSA', () => {
  it.each([
    ['P-256', 'SHA-256'],
    ['P-256', 'SHA-1'],
    ['P-384', 'SHA-384'],
    ['P-384', 'SHA-256'],
    ['P-521', 'SHA-512'],
  ] as const)('verifies %s with %s', (curve, hash) => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: curve });
    const key = keyOf(publicKey);
    expect(key).toMatchObject({ kind: 'ec', curve });
    for (let attempt = 0; attempt < 4; attempt++) {
      // DER signatures (Node's default), with high and low S values over several runs.
      const signature = createSign(NODE_HASH[hash]).update(message).sign(privateKey);
      expect(verifySignature({ key, algorithm: algorithm(ECDSA_WITH[hash]), digest: 'SHA-256', message, signature })).toBe(true);
      expect(verifySignature({ key, algorithm: algorithm(OID.ecPublicKey), digest: hash, message, signature })).toBe(true);
      expect(verifySignature({ key, algorithm: algorithm(ECDSA_WITH[hash]), digest: hash, message: tampered(message), signature })).toBe(false);
    }
    expect(verifySignature({ key, algorithm: algorithm(ECDSA_WITH[hash]), digest: hash, message, signature: Uint8Array.of(0x30, 0) })).toBe(false);
  });
});

describe('unsupported cases', () => {
  const rsa = keyOf(generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey);
  const ec = keyOf(generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey);
  const ed = keyOf(generateKeyPairSync('ed25519').publicKey);
  const input = { digest: 'SHA-256' as const, message, signature: new Uint8Array(64) };

  it('names keys it cannot use', () => {
    expect(ed).toEqual({ kind: 'other', name: 'Ed25519' });
    expect(() => verifySignature({ ...input, key: ed, algorithm: algorithm(OID.ed25519) })).toThrow(UnsupportedAlgorithmError);
    expect(keyOf(generateKeyPairSync('ec', { namedCurve: 'secp256k1' }).publicKey)).toEqual({
      kind: 'other',
      name: 'EC key on curve 1.3.132.0.10',
    });
  });

  it('refuses an algorithm that does not fit the key', () => {
    expect(() => verifySignature({ ...input, key: ec, algorithm: algorithm(RSA_WITH['SHA-256']) })).toThrow('does not match the key type');
    expect(() => verifySignature({ ...input, key: rsa, algorithm: algorithm(ECDSA_WITH['SHA-256']) })).toThrow('does not match the key type');
    expect(() => verifySignature({ ...input, key: ec, algorithm: algorithm(OID.rsassaPss) })).toThrow('not RSA');
    expect(() => verifySignature({ ...input, key: rsa, algorithm: algorithm('1.2.3.4') })).toThrow('1.2.3.4 is not supported');
  });

  it('names digest algorithms it does not support', () => {
    expect(digestAlgorithmFor('2.16.840.1.101.3.4.2.1')).toBe('SHA-256');
    expect(() => digestAlgorithmFor('1.2.840.113549.2.5')).toThrow('The digest algorithm MD5 is not supported');
    expect(() => digestAlgorithmFor('2.16.840.1.101.3.4.2.4')).toThrow('SHA-224');
  });

  it('names signature algorithms', () => {
    expect(signatureAlgorithmName(algorithm(RSA_WITH['SHA-384']))).toBe('RSA PKCS#1 v1.5 with SHA-384');
    expect(signatureAlgorithmName(algorithm(OID.rsaEncryption), 'SHA-256')).toBe('RSA PKCS#1 v1.5 with SHA-256');
    expect(signatureAlgorithmName(algorithm(ECDSA_WITH['SHA-512']))).toBe('ECDSA with SHA-512');
    expect(signatureAlgorithmName(algorithm(OID.rsassaPss, pssParameters('SHA-256', 32)))).toBe('RSA-PSS with SHA-256');
  });
});
