/**
 * Reads X.509 certificates (RFC 5280): enough to show who a certificate names and to verify signatures with its key.
 * Nothing here decides whether a certificate is trusted.
 */

import { sha256 } from '@noble/hashes/sha2.js';

import { bitLength } from '@/crypto/bigint';
import {
  TAG,
  DerError,
  children,
  contentBytes,
  elementBytes,
  isContext,
  isUniversal,
  readBitString,
  readElement,
  readInteger,
  readObjectIdentifier,
  readOctetString,
  readString,
  readTime,
  sequenceOf,
  type DerElement,
} from '@/encoding/der-reader';

export const OID = {
  rsaEncryption: '1.2.840.113549.1.1.1',
  rsassaPss: '1.2.840.113549.1.1.10',
  mgf1: '1.2.840.113549.1.1.8',
  ecPublicKey: '1.2.840.10045.2.1',
  ed25519: '1.3.101.112',
  ed448: '1.3.101.113',
  dsa: '1.2.840.10040.4.1',
  p256: '1.2.840.10045.3.1.7',
  p384: '1.3.132.0.34',
  p521: '1.3.132.0.35',
  subjectKeyIdentifier: '2.5.29.14',
} as const;

/** Short names for the attribute types seen in names, in the style of RFC 4514 and OpenSSL. */
const NAME_ATTRIBUTES: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.4': 'SN',
  '2.5.4.5': 'serialNumber',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.9': 'street',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '2.5.4.12': 'title',
  '2.5.4.42': 'GN',
  '2.5.4.43': 'initials',
  '2.5.4.46': 'dnQualifier',
  '2.5.4.97': 'organizationIdentifier',
  '0.9.2342.19200300.100.1.25': 'DC',
  '0.9.2342.19200300.100.1.1': 'UID',
  '1.2.840.113549.1.9.1': 'emailAddress',
};

export type NameAttribute = { type: string; name: string; value: string };

export type DistinguishedName = {
  /** The encoded Name, as compared when matching an issuer. */
  der: Uint8Array;
  /** Attributes in the order they are encoded (most general first, usually C or DC). */
  attributes: NameAttribute[];
};

export type PublicKey =
  | { kind: 'rsa'; modulus: bigint; exponent: bigint; bits: number; pss: boolean }
  | { kind: 'ec'; curve: 'P-256' | 'P-384' | 'P-521'; point: Uint8Array; bits: number }
  | { kind: 'other'; name: string };

export type Certificate = {
  der: Uint8Array;
  serial: bigint;
  /** The serial number's encoded bytes, as hexadecimal pairs separated by colons. */
  serialHex: string;
  issuer: DistinguishedName;
  subject: DistinguishedName;
  notBefore: Date;
  notAfter: Date;
  publicKey: PublicKey;
  subjectKeyIdentifier: Uint8Array | null;
  /** The certificate's own signature algorithm, as an object identifier. */
  signatureAlgorithm: string;
};

export type AlgorithmIdentifier = { oid: string; parameters: DerElement | null };

export function readAlgorithmIdentifier(element: DerElement | undefined, what = 'an algorithm identifier'): AlgorithmIdentifier {
  const [oid, parameters] = sequenceOf(element, what);
  return { oid: readObjectIdentifier(oid, what), parameters: parameters ?? null };
}

function readName(element: DerElement | undefined): DistinguishedName {
  const attributes: NameAttribute[] = [];
  for (const set of sequenceOf(element, 'a name')) {
    for (const pair of children(set)) {
      const [type, value] = sequenceOf(pair, 'a name attribute');
      const oid = readObjectIdentifier(type);
      attributes.push({ type: oid, name: NAME_ATTRIBUTES[oid] ?? oid, value: (value && readString(value)) ?? '(not text)' });
    }
  }
  return { der: elementBytes(element as DerElement), attributes };
}

/**
 * A name in one line, most specific first as RFC 4514 writes it, such as "CN=Example, O=Example Org, C=GB". Commas and
 * other special characters in values are escaped with a backslash.
 */
export function formatName(name: DistinguishedName): string {
  if (name.attributes.length === 0) return '(empty)';
  return [...name.attributes]
    .reverse()
    .map(({ name: type, value }) => `${type}=${value.replace(/([,+"\\<>;=])/g, '\\$1').replace(/^([ #])/, '\\$1')}`)
    .join(', ');
}

/** The most specific common name, or the whole name when there is none. */
export function displayName(name: DistinguishedName): string {
  const common = name.attributes.filter((attribute) => attribute.name === 'CN');
  return common.length > 0 ? common[common.length - 1].value : formatName(name);
}

/** Reads a SubjectPublicKeyInfo: the key type and the key. */
export function readPublicKey(element: DerElement | undefined): PublicKey {
  const [algorithmElement, keyElement] = sequenceOf(element, 'a public key');
  const algorithm = readAlgorithmIdentifier(algorithmElement);
  const keyBytes = readBitString(keyElement, 'a public key');
  switch (algorithm.oid) {
    case OID.rsaEncryption:
    case OID.rsassaPss: {
      const [modulusElement, exponentElement] = sequenceOf(readElement(keyBytes), 'an RSA public key');
      const modulus = readInteger(modulusElement);
      const exponent = readInteger(exponentElement);
      if (modulus <= 0n || exponent <= 0n) throw new DerError('Invalid RSA public key');
      return { kind: 'rsa', modulus, exponent, bits: bitLength(modulus), pss: algorithm.oid === OID.rsassaPss };
    }
    case OID.ecPublicKey: {
      const curveOid = algorithm.parameters && isUniversal(algorithm.parameters, TAG.OBJECT_IDENTIFIER)
        ? readObjectIdentifier(algorithm.parameters)
        : null;
      const curve = curveOid === OID.p256 ? 'P-256' : curveOid === OID.p384 ? 'P-384' : curveOid === OID.p521 ? 'P-521' : null;
      if (!curve) return { kind: 'other', name: `EC key on curve ${curveOid ?? '(explicit parameters)'}` };
      return { kind: 'ec', curve, point: keyBytes, bits: curve === 'P-256' ? 256 : curve === 'P-384' ? 384 : 521 };
    }
    case OID.ed25519:
      return { kind: 'other', name: 'Ed25519' };
    case OID.ed448:
      return { kind: 'other', name: 'Ed448' };
    case OID.dsa:
      return { kind: 'other', name: 'DSA' };
    default:
      return { kind: 'other', name: `Key type ${algorithm.oid}` };
  }
}

/** A short description of a key, such as "RSA 2048-bit" or "ECDSA P-256". */
export function describePublicKey(key: PublicKey): string {
  switch (key.kind) {
    case 'rsa':
      return `${key.pss ? 'RSA-PSS' : 'RSA'} ${key.bits}-bit`;
    case 'ec':
      return `ECDSA ${key.curve}`;
    case 'other':
      return key.name;
  }
}

function hexPairs(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(':');
}

/** The SHA-256 digest of the certificate's encoding, in uppercase hexadecimal pairs with colons, as OpenSSL shows it. */
export function certificateFingerprint(certificate: Certificate): string {
  return hexPairs(sha256(certificate.der));
}

/** Parses one certificate from its DER element. */
export function parseCertificate(element: DerElement): Certificate {
  const [tbsElement, signatureAlgorithmElement] = sequenceOf(element, 'a certificate');
  const fields = sequenceOf(tbsElement, 'the certificate contents');
  let index = 0;
  if (fields[0] && isContext(fields[0], 0)) index++;
  const serialElement = fields[index++];
  const serial = readInteger(serialElement, 'a serial number');
  index++; // The signature algorithm, repeated from outside.
  const issuer = readName(fields[index++]);
  const [notBefore, notAfter] = sequenceOf(fields[index++], 'a validity period');
  const subject = readName(fields[index++]);
  const publicKey = readPublicKey(fields[index++]);
  let subjectKeyIdentifier: Uint8Array | null = null;
  for (const field of fields.slice(index)) {
    if (!isContext(field, 3)) continue;
    const [extensions] = children(field);
    for (const extension of sequenceOf(extensions, 'extensions')) {
      const parts = sequenceOf(extension, 'an extension');
      if (readObjectIdentifier(parts[0]) !== OID.subjectKeyIdentifier) continue;
      const value = readOctetString(parts[parts.length - 1]);
      subjectKeyIdentifier = readOctetString(readElement(value));
    }
  }
  return {
    der: elementBytes(element),
    serial,
    serialHex: hexPairs(contentBytes(serialElement)),
    issuer,
    subject,
    notBefore: readTime(notBefore, 'a validity date'),
    notAfter: readTime(notAfter, 'a validity date'),
    publicKey,
    subjectKeyIdentifier,
    signatureAlgorithm: readAlgorithmIdentifier(signatureAlgorithmElement).oid,
  };
}

/** Whether two byte arrays hold the same bytes. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false;
  return true;
}

/**
 * Orders certificates from `first` up through its issuers, as far as the given certificates go, followed by any that
 * are not part of that path.
 */
export function orderChain(first: Certificate | null, certificates: readonly Certificate[]): Certificate[] {
  const ordered: Certificate[] = [];
  let current = first;
  while (current && !ordered.includes(current)) {
    ordered.push(current);
    const issuerName = current.issuer.der;
    current = certificates.find((candidate) => !ordered.includes(candidate) && sameBytes(candidate.subject.der, issuerName)) ?? null;
  }
  return [...ordered, ...certificates.filter((certificate) => !ordered.includes(certificate))];
}
