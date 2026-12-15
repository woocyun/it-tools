/**
 * Verifies a signature over a message with a certificate's public key: RSA PKCS#1 v1.5 and RSA-PSS (RFC 8017), and
 * ECDSA on P-256, P-384 and P-521 (with @noble/curves). Hashing is synchronous, since signed messages here are small.
 */

import { p256, p384, p521 } from '@noble/curves/nist.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js';

import { bigIntToBytes, bytesToBigInt, modPow } from '@/crypto/bigint';
import type { HashAlgorithm } from '@/crypto/hash';
import { concatBytes, derNull, derObjectIdentifier, derOctetString, derSequence } from '@/encoding/der';
import { children, isContext, readInteger, type DerElement } from '@/encoding/der-reader';

import { OID, readAlgorithmIdentifier, sameBytes, type AlgorithmIdentifier, type PublicKey } from './x509';

/** Hash algorithms that signatures here may use. MD5 is left out on purpose: it is broken for signatures. */
export type SignatureHash = Exclude<HashAlgorithm, 'MD5'>;

/** Object identifiers of the digest algorithms, as written in AlgorithmIdentifier. */
export const DIGEST_OIDS: Record<SignatureHash, string> = {
  'SHA-1': '1.3.14.3.2.26',
  'SHA-256': '2.16.840.1.101.3.4.2.1',
  'SHA-384': '2.16.840.1.101.3.4.2.2',
  'SHA-512': '2.16.840.1.101.3.4.2.3',
};

/** Names of digest algorithms that are recognised but not supported, for messages. */
const OTHER_DIGESTS: Record<string, string> = {
  '1.2.840.113549.2.5': 'MD5',
  '2.16.840.1.101.3.4.2.4': 'SHA-224',
  '2.16.840.1.101.3.4.2.8': 'SHA3-256',
  '2.16.840.1.101.3.4.2.9': 'SHA3-384',
  '2.16.840.1.101.3.4.2.10': 'SHA3-512',
  '1.3.36.3.2.1': 'RIPEMD-160',
};

/** Signature algorithms that fix their hash. */
const SIGNATURE_HASH: Record<string, { key: 'rsa' | 'ec'; hash: SignatureHash }> = {
  '1.2.840.113549.1.1.5': { key: 'rsa', hash: 'SHA-1' },
  '1.2.840.113549.1.1.11': { key: 'rsa', hash: 'SHA-256' },
  '1.2.840.113549.1.1.12': { key: 'rsa', hash: 'SHA-384' },
  '1.2.840.113549.1.1.13': { key: 'rsa', hash: 'SHA-512' },
  '1.2.840.10045.4.1': { key: 'ec', hash: 'SHA-1' },
  '1.2.840.10045.4.3.2': { key: 'ec', hash: 'SHA-256' },
  '1.2.840.10045.4.3.3': { key: 'ec', hash: 'SHA-384' },
  '1.2.840.10045.4.3.4': { key: 'ec', hash: 'SHA-512' },
};

/** Thrown when an algorithm is recognised as valid but this code does not handle it. */
export class UnsupportedAlgorithmError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedAlgorithmError';
  }
}

export function hashSync(algorithm: SignatureHash, data: Uint8Array): Uint8Array {
  switch (algorithm) {
    case 'SHA-1':
      return sha1(data);
    case 'SHA-256':
      return sha256(data);
    case 'SHA-384':
      return sha384(data);
    case 'SHA-512':
      return sha512(data);
  }
}

const DIGEST_LENGTH: Record<SignatureHash, number> = { 'SHA-1': 20, 'SHA-256': 32, 'SHA-384': 48, 'SHA-512': 64 };

/** The hash named by a digest AlgorithmIdentifier; throws UnsupportedAlgorithmError for others. */
export function digestAlgorithmFor(oid: string): SignatureHash {
  for (const [name, value] of Object.entries(DIGEST_OIDS)) if (value === oid) return name as SignatureHash;
  throw new UnsupportedAlgorithmError(`The digest algorithm ${OTHER_DIGESTS[oid] ?? oid} is not supported`);
}

/** A readable name for a signature algorithm, as given in a signer's info or a certificate. */
export function signatureAlgorithmName(algorithm: AlgorithmIdentifier, digest?: string): string {
  const fixed = SIGNATURE_HASH[algorithm.oid];
  if (fixed) return `${fixed.key === 'rsa' ? 'RSA PKCS#1 v1.5' : 'ECDSA'} with ${fixed.hash}`;
  if (algorithm.oid === OID.rsassaPss) {
    try {
      return `RSA-PSS with ${pssParameters(algorithm.parameters).hash}`;
    } catch {
      return 'RSA-PSS';
    }
  }
  // These name only the key type; the hash is the signer's digest algorithm.
  const withDigest = digest ? ` with ${digest}` : '';
  if (algorithm.oid === OID.rsaEncryption) return `RSA PKCS#1 v1.5${withDigest}`;
  if (algorithm.oid === OID.ecPublicKey) return `ECDSA${withDigest}`;
  if (algorithm.oid === OID.ed25519) return 'Ed25519';
  return algorithm.oid;
}

type PssParameters = { hash: SignatureHash; mgfHash: SignatureHash; saltLength: number };

function pssParameters(parameters: DerElement | null): PssParameters {
  const result: PssParameters = { hash: 'SHA-1', mgfHash: 'SHA-1', saltLength: 20 };
  if (!parameters) return result;
  for (const field of children(parameters)) {
    const [inner] = children(field);
    if (isContext(field, 0)) {
      result.hash = digestAlgorithmFor(readAlgorithmIdentifier(inner).oid);
    } else if (isContext(field, 1)) {
      const mgf = readAlgorithmIdentifier(inner);
      if (mgf.oid !== OID.mgf1 || !mgf.parameters) throw new UnsupportedAlgorithmError('Only MGF1 is supported for RSA-PSS');
      result.mgfHash = digestAlgorithmFor(readAlgorithmIdentifier(mgf.parameters).oid);
    } else if (isContext(field, 2)) {
      const salt = readInteger(inner);
      if (salt < 0n || salt > 4096n) throw new UnsupportedAlgorithmError('Invalid RSA-PSS salt length');
      result.saltLength = Number(salt);
    } else if (isContext(field, 3)) {
      if (readInteger(inner) !== 1n) throw new UnsupportedAlgorithmError('Unsupported RSA-PSS trailer field');
    }
  }
  return result;
}

function rsaPublic(key: Extract<PublicKey, { kind: 'rsa' }>, signature: Uint8Array, length: number): Uint8Array | null {
  const value = bytesToBigInt(signature);
  if (value >= key.modulus) return null;
  const result = modPow(value, key.exponent, key.modulus);
  try {
    return bigIntToBytes(result, length);
  } catch {
    return null;
  }
}

function verifyPkcs1(key: Extract<PublicKey, { kind: 'rsa' }>, hash: SignatureHash, message: Uint8Array, signature: Uint8Array): boolean {
  const length = Math.ceil(key.bits / 8);
  if (signature.length > length) return false;
  const encoded = rsaPublic(key, signature, length);
  if (!encoded) return false;
  const digest = hashSync(hash, message);
  const oid = derObjectIdentifier(DIGEST_OIDS[hash]);
  // DigestInfo is written with NULL parameters; some older signers left them out, which RFC 8017 also allows reading.
  const candidates = [
    derSequence(derSequence(oid, derNull()), derOctetString(digest)),
    derSequence(derSequence(oid), derOctetString(digest)),
  ];
  return candidates.some((digestInfo) => {
    const padding = length - digestInfo.length - 3;
    if (padding < 8) return false;
    const expected = concatBytes(Uint8Array.of(0, 1), new Uint8Array(padding).fill(0xff), Uint8Array.of(0), digestInfo);
    return sameBytes(expected, encoded);
  });
}

function mgf1(hash: SignatureHash, seed: Uint8Array, length: number): Uint8Array {
  const output = new Uint8Array(length);
  for (let counter = 0, at = 0; at < length; counter++) {
    const block = hashSync(hash, concatBytes(seed, Uint8Array.of(counter >>> 24, (counter >>> 16) & 0xff, (counter >>> 8) & 0xff, counter & 0xff)));
    output.set(block.subarray(0, Math.min(block.length, length - at)), at);
    at += block.length;
  }
  return output;
}

function verifyPss(key: Extract<PublicKey, { kind: 'rsa' }>, parameters: PssParameters, message: Uint8Array, signature: Uint8Array): boolean {
  const modulusLength = Math.ceil(key.bits / 8);
  if (signature.length > modulusLength) return false;
  const emBits = key.bits - 1;
  const emLength = Math.ceil(emBits / 8);
  const decoded = rsaPublic(key, signature, modulusLength);
  if (!decoded) return false;
  // When the modulus is a whole number of bytes, the encoded message is one byte shorter, and that byte must be 0.
  if (modulusLength > emLength && decoded[0] !== 0) return false;
  const em = decoded.subarray(modulusLength - emLength);
  const hLength = DIGEST_LENGTH[parameters.hash];
  const sLength = parameters.saltLength;
  if (emLength < hLength + sLength + 2 || em[emLength - 1] !== 0xbc) return false;
  const maskedDb = em.subarray(0, emLength - hLength - 1);
  const h = em.subarray(emLength - hLength - 1, emLength - 1);
  const topBits = 8 * emLength - emBits;
  const topMask = topBits === 0 ? 0 : (0xff << (8 - topBits)) & 0xff;
  if ((maskedDb[0] & topMask) !== 0) return false;
  const db = mgf1(parameters.mgfHash, h, maskedDb.length);
  for (let index = 0; index < db.length; index++) db[index] ^= maskedDb[index];
  db[0] &= ~topMask & 0xff;
  const separator = emLength - hLength - sLength - 2;
  for (let index = 0; index < separator; index++) if (db[index] !== 0) return false;
  if (db[separator] !== 1) return false;
  const salt = db.subarray(db.length - sLength);
  const mHash = hashSync(parameters.hash, message);
  const expected = hashSync(parameters.hash, concatBytes(new Uint8Array(8), mHash, salt));
  return sameBytes(expected, h);
}

function verifyEcdsa(key: Extract<PublicKey, { kind: 'ec' }>, hash: SignatureHash, message: Uint8Array, signature: Uint8Array): boolean {
  const curve = key.curve === 'P-256' ? p256 : key.curve === 'P-384' ? p384 : p521;
  try {
    return curve.verify(signature, hashSync(hash, message), key.point, { prehash: false, lowS: false, format: 'der' });
  } catch {
    // A signature or key that does not decode cannot be valid.
    return false;
  }
}

export type VerifyInput = {
  key: PublicKey;
  /** The signature algorithm as stated next to the signature. */
  algorithm: AlgorithmIdentifier;
  /** The hash to use when the algorithm does not name one (rsaEncryption or id-ecPublicKey alone, as CMS allows). */
  digest: SignatureHash;
  message: Uint8Array;
  signature: Uint8Array;
};

/**
 * Whether `signature` is valid for `message` under `key`. Throws UnsupportedAlgorithmError when the algorithm or key
 * type is not one this code handles, and when they do not go together.
 */
export function verifySignature({ key, algorithm, digest, message, signature }: VerifyInput): boolean {
  if (key.kind === 'other') throw new UnsupportedAlgorithmError(`${key.name} keys are not supported`);
  const fixed = SIGNATURE_HASH[algorithm.oid];
  if (algorithm.oid === OID.rsassaPss) {
    if (key.kind !== 'rsa') throw new UnsupportedAlgorithmError('The signature is RSA-PSS but the key is not RSA');
    return verifyPss(key, pssParameters(algorithm.parameters), message, signature);
  }
  const expectedKey = fixed?.key ?? (algorithm.oid === OID.rsaEncryption ? 'rsa' : algorithm.oid === OID.ecPublicKey ? 'ec' : null);
  if (!expectedKey) throw new UnsupportedAlgorithmError(`The signature algorithm ${signatureAlgorithmName(algorithm)} is not supported`);
  if (expectedKey !== key.kind) throw new UnsupportedAlgorithmError('The signature algorithm does not match the key type');
  const hash = fixed?.hash ?? digest;
  return key.kind === 'rsa' ? verifyPkcs1(key, hash, message, signature) : verifyEcdsa(key, hash, message, signature);
}
