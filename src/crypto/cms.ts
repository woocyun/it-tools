/**
 * Reads CMS SignedData (RFC 5652, also known as PKCS#7): the signers, their signed attributes and the certificates
 * included. Checking the digests and signatures is left to the caller, which knows what was signed.
 */

import { concatBytes } from '@/encoding/der';
import {
  TAG,
  DerError,
  children,
  elementBytes,
  expectUniversal,
  isContext,
  isUniversal,
  readElement,
  readInteger,
  readObjectIdentifier,
  readOctetString,
  readTime,
  sequenceOf,
  type DerElement,
} from '@/encoding/der-reader';

import { parseCertificate, readAlgorithmIdentifier, sameBytes, type AlgorithmIdentifier, type Certificate } from './x509';

export const CMS_OID = {
  data: '1.2.840.113549.1.7.1',
  signedData: '1.2.840.113549.1.7.2',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
  timeStampToken: '1.2.840.113549.1.9.16.2.14',
  tstInfo: '1.2.840.113549.1.9.16.1.4',
} as const;

export type SignerIdentifier =
  | { kind: 'issuer-and-serial'; issuer: Uint8Array; serial: bigint }
  | { kind: 'key-id'; keyId: Uint8Array };

export type SignerInfo = {
  signerId: SignerIdentifier;
  digestAlgorithm: AlgorithmIdentifier;
  /**
   * The signed attributes as they are signed: re-tagged as a SET OF (RFC 5652 section 5.4). Null when the signer
   * signed the content directly.
   */
  signedAttributes: Uint8Array | null;
  /** The messageDigest attribute, when there are signed attributes. */
  messageDigest: Uint8Array | null;
  /** The contentType attribute, as an object identifier. */
  contentType: string | null;
  /** The signingTime attribute. It is the signer's own claim. */
  signingTime: Date | null;
  signatureAlgorithm: AlgorithmIdentifier;
  signature: Uint8Array;
  /** Whether an RFC 3161 timestamp token is attached as an unsigned attribute. */
  hasTimestamp: boolean;
};

export type SignedData = {
  /** The type of the content that was signed. */
  contentType: string;
  /** The content when it is included (attached signature); null when it is detached. */
  content: Uint8Array | null;
  certificates: Certificate[];
  /** Entries in the certificate set that are not X.509 certificates or could not be read. */
  skippedCertificates: number;
  signers: SignerInfo[];
};

function readAttributes(element: DerElement): Map<string, DerElement[]> {
  const attributes = new Map<string, DerElement[]>();
  for (const attribute of children(element)) {
    const [type, values] = sequenceOf(attribute, 'an attribute');
    const oid = readObjectIdentifier(type);
    if (attributes.has(oid)) throw new DerError('An attribute appears twice');
    attributes.set(oid, children(expectUniversal(values, TAG.SET, 'attribute values')));
  }
  return attributes;
}

function single(attributes: Map<string, DerElement[]>, oid: string, what: string): DerElement | null {
  const values = attributes.get(oid);
  if (!values) return null;
  if (values.length !== 1) throw new DerError(`The ${what} attribute must have one value`);
  return values[0];
}

function readSignerInfo(element: DerElement): SignerInfo {
  const fields = sequenceOf(element, 'signer info');
  let index = 1; // After the version.
  const sid = fields[index++];
  let signerId: SignerIdentifier;
  if (sid && isUniversal(sid, TAG.SEQUENCE)) {
    const [issuer, serial] = children(sid);
    expectUniversal(issuer, TAG.SEQUENCE, 'an issuer name');
    signerId = { kind: 'issuer-and-serial', issuer: elementBytes(issuer), serial: readInteger(serial) };
  } else if (sid && isContext(sid, 0)) {
    signerId = { kind: 'key-id', keyId: sid.source.subarray(sid.contentStart, sid.contentEnd) };
  } else {
    throw new DerError('Expected a signer identifier');
  }
  const digestAlgorithm = readAlgorithmIdentifier(fields[index++], 'a digest algorithm');
  let signedAttributes: Uint8Array | null = null;
  let attributes = new Map<string, DerElement[]>();
  if (fields[index] && isContext(fields[index], 0)) {
    const element = fields[index++];
    if (element.contentEnd + 2 === element.end && element.source[element.start + 1] === 0x80) {
      throw new DerError('The signed attributes use an indefinite length, which DER does not allow');
    }
    attributes = readAttributes(element);
    // Signed as a SET OF: the same bytes with the universal SET tag in place of [0].
    signedAttributes = concatBytes(Uint8Array.of(0x31), element.source.subarray(element.start + 1, element.end));
  }
  const signatureAlgorithm = readAlgorithmIdentifier(fields[index++], 'a signature algorithm');
  const signature = readOctetString(fields[index++], 'a signature value');
  let hasTimestamp = false;
  if (fields[index] && isContext(fields[index], 1)) {
    hasTimestamp = readAttributes(fields[index]).has(CMS_OID.timeStampToken);
  }
  const digest = single(attributes, CMS_OID.messageDigest, 'messageDigest');
  const type = single(attributes, CMS_OID.contentType, 'contentType');
  const time = single(attributes, CMS_OID.signingTime, 'signingTime');
  if (signedAttributes && (!digest || !type)) {
    throw new DerError('Signed attributes must include the content type and message digest');
  }
  return {
    signerId,
    digestAlgorithm,
    signedAttributes,
    messageDigest: digest ? readOctetString(digest, 'a message digest') : null,
    contentType: type ? readObjectIdentifier(type) : null,
    signingTime: time ? readTime(time, 'a signing time') : null,
    signatureAlgorithm,
    signature,
    hasTimestamp,
  };
}

/**
 * Parses a ContentInfo holding SignedData. Bytes after the encoded value are ignored, since PDF signature values are
 * padded with zeros to a fixed size.
 */
export function parseSignedData(bytes: Uint8Array): SignedData {
  const contentInfo = sequenceOf(readElement(bytes), 'a CMS ContentInfo');
  if (readObjectIdentifier(contentInfo[0]) !== CMS_OID.signedData) throw new DerError('The CMS message is not SignedData');
  const wrapper = contentInfo[1];
  if (!wrapper || !isContext(wrapper, 0)) throw new DerError('The CMS message has no content');
  const fields = sequenceOf(children(wrapper)[0], 'SignedData');
  let index = 2; // After the version and the digest algorithms.
  const encapsulated = sequenceOf(fields[index++], 'the encapsulated content');
  const contentType = readObjectIdentifier(encapsulated[0]);
  let content: Uint8Array | null = null;
  if (encapsulated[1] && isContext(encapsulated[1], 0)) {
    content = readOctetString(children(encapsulated[1])[0], 'the signed content');
  }
  const certificates: Certificate[] = [];
  let skippedCertificates = 0;
  if (fields[index] && isContext(fields[index], 0)) {
    for (const entry of children(fields[index++])) {
      if (!isUniversal(entry, TAG.SEQUENCE)) {
        skippedCertificates++;
        continue;
      }
      try {
        certificates.push(parseCertificate(entry));
      } catch {
        skippedCertificates++;
      }
    }
  }
  if (fields[index] && isContext(fields[index], 1)) index++; // Revocation information is not used.
  const signers = children(expectUniversal(fields[index], TAG.SET, 'signer infos')).map(readSignerInfo);
  if (signers.length === 0) throw new DerError('The CMS message has no signers');
  return { contentType, content, certificates, skippedCertificates, signers };
}

/** The certificate a signer identifies, if it is among `certificates`. */
export function findSignerCertificate(signer: SignerInfo, certificates: readonly Certificate[]): Certificate | null {
  const id = signer.signerId;
  return (
    certificates.find((certificate) =>
      id.kind === 'issuer-and-serial'
        ? certificate.serial === id.serial && sameBytes(certificate.issuer.der, id.issuer)
        : certificate.subjectKeyIdentifier !== null && sameBytes(certificate.subjectKeyIdentifier, id.keyId),
    ) ?? null
  );
}
