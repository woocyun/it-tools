import { CMS_OID, findSignerCertificate, parseSignedData, type SignedData, type SignerInfo } from '@/crypto/cms';
import type { DigestBytes } from '@/crypto/hmac';
import {
  DIGEST_OIDS,
  UnsupportedAlgorithmError,
  digestAlgorithmFor,
  signatureAlgorithmName,
  verifySignature,
  type SignatureHash,
} from '@/crypto/verify-signature';
import {
  certificateFingerprint,
  describePublicKey,
  displayName,
  formatName,
  orderChain,
  readAlgorithmIdentifier,
  sameBytes,
  type Certificate,
} from '@/crypto/x509';
import { DerError, readElement, readOctetString, sequenceOf } from '@/encoding/der-reader';

import {
  findToken,
  indexOfBytes,
  nameEntry,
  objectContaining,
  parsePdfDate,
  textEntry,
  type PdfValue,
} from './pdf';

/** The largest file the tool reads. A few megabytes is typical for a signed PDF; this leaves room without risking memory. */
export const MAX_FILE_BYTES = 20_000_000;

export const MAX_FILE_LABEL = '20 MB';

type Dict = Extract<PdfValue, { kind: 'dict' }>;

/** One check and its outcome. `warn` marks something worth knowing that does not make the signature invalid. */
export type Step = { status: 'pass' | 'fail' | 'warn' | 'unknown'; title: string; detail?: string };

export type CertificateInfo = {
  subject: string;
  /** The subject's common name, or the whole subject if it has none. */
  name: string;
  issuer: string;
  notBefore: Date;
  notAfter: Date;
  serial: string;
  key: string;
  sha256: string;
  selfSigned: boolean;
};

export type SignatureReport = {
  /** The field's name (/T), when it could be read. */
  fieldName: string | null;
  /** The signer: the certificate's common name, else the /Name the PDF gives. */
  signer: string | null;
  /** /Name in the signature dictionary. */
  nameInPdf: string | null;
  /** /M: the signing time the PDF claims, and its text when it is not a readable date. */
  claimedTime: Date | null;
  claimedTimeText: string | null;
  /** The signingTime attribute inside the signature, also the signer's own claim. */
  signedAttributeTime: Date | null;
  reason: string | null;
  location: string | null;
  contactInfo: string | null;
  subFilter: string | null;
  isTimestamp: boolean;
  byteRange: number[];
  digestAlgorithm: string | null;
  signatureAlgorithm: string | null;
  hasTimestampToken: boolean;
  coverage: Step;
  integrity: Step;
  signatureValue: Step;
  /** The signer's certificate first, then its issuers, then any other certificates included. */
  certificates: CertificateInfo[];
  verdict: 'valid' | 'valid-earlier-revision' | 'invalid' | 'unknown';
};

export type CheckResult =
  | { kind: 'error'; message: string }
  | { kind: 'checked'; fileSize: number; signatures: SignatureReport[] };

type FoundSignature = { dict: Dict; fieldName: string | null };

const SUPPORTED_SUB_FILTERS = ['adbe.pkcs7.detached', 'ETSI.CAdES.detached', 'adbe.pkcs7.sha1', 'ETSI.RFC3161'];

function isPdf(bytes: Uint8Array): boolean {
  return indexOfBytes(bytes.subarray(0, 1024), '%PDF-') !== -1;
}

function walkDicts(value: PdfValue, visit: (dict: Dict, parent: Dict | null) => void, parent: Dict | null = null): void {
  if (value.kind === 'dict') {
    visit(value, parent);
    for (const child of value.entries.values()) walkDicts(child, visit, value);
  } else if (value.kind === 'array') {
    for (const item of value.items) walkDicts(item, visit, parent);
  }
}

/** Names of signature fields by the object number of the signature dictionary they point to (/V n 0 R). */
function fieldNamesByReference(bytes: Uint8Array): Map<string, string> {
  const names = new Map<string, string>();
  const seen = new Set<number>();
  for (const position of findToken(bytes, '/FT')) {
    const object = objectContaining(bytes, position);
    if (!object || seen.has(object.start)) continue;
    seen.add(object.start);
    walkDicts(object.value, (dict) => {
      const value = dict.entries.get('V');
      const title = textEntry(dict, 'T');
      if (nameEntry(dict, 'FT') === 'Sig' && value?.kind === 'ref' && title !== null) {
        names.set(`${value.number} ${value.generation}`, title);
      }
    });
  }
  return names;
}

/** Every signature dictionary in the file, in file order, including ones from earlier revisions. */
export function findSignatures(bytes: Uint8Array): FoundSignature[] {
  const found: FoundSignature[] = [];
  const seen = new Set<number>();
  let fieldNames: Map<string, string> | null = null;
  for (const position of findToken(bytes, '/ByteRange')) {
    const object = objectContaining(bytes, position);
    if (!object) continue;
    walkDicts(object.value, (dict, parent) => {
      if (seen.has(dict.start) || !dict.entries.has('ByteRange') || dict.entries.get('Contents')?.kind !== 'string') return;
      seen.add(dict.start);
      let fieldName = parent && nameEntry(parent, 'FT') === 'Sig' ? textEntry(parent, 'T') : null;
      if (fieldName === null && dict === object.value) {
        fieldNames ??= fieldNamesByReference(bytes);
        fieldName = fieldNames.get(`${object.number} ${object.generation}`) ?? null;
      }
      found.push({ dict, fieldName });
    });
  }
  return found.sort((a, b) => a.dict.start - b.dict.start);
}

/** A size in decimal units, as the Files app shows it. */
function describeBytes(count: number): string {
  if (count < 1000) return `${count} byte${count === 1 ? '' : 's'}`;
  if (count < 1_000_000) return `${(count / 1000).toFixed(1)} KB`;
  return `${(count / 1_000_000).toFixed(1)} MB`;
}

/** Counts "%%EOF" markers from `from` on: each ends a revision. */
function revisionsAfter(bytes: Uint8Array, from: number): number {
  return findToken(bytes, '%%EOF', from).length;
}

type Coverage = { step: Step; ranges: [number, number][] | null; coversAll: boolean };

function checkCoverage(bytes: Uint8Array, dict: Dict): Coverage {
  const value = dict.entries.get('ByteRange');
  const contents = dict.entries.get('Contents');
  const invalid = (detail: string): Coverage => ({
    step: { status: 'fail', title: 'Byte range is not valid', detail },
    ranges: null,
    coversAll: false,
  });
  if (value?.kind !== 'array' || value.items.length === 0 || value.items.length % 2 !== 0) {
    return invalid('/ByteRange must be pairs of numbers: where each signed part starts and how long it is.');
  }
  const numbers = value.items.map((item) => (item.kind === 'number' && Number.isInteger(item.value) && item.value >= 0 ? item.value : -1));
  if (numbers.includes(-1)) return invalid('/ByteRange holds something other than whole numbers.');
  const ranges: [number, number][] = [];
  for (let index = 0; index < numbers.length; index += 2) ranges.push([numbers[index], numbers[index] + numbers[index + 1]]);
  if (ranges[0][0] !== 0) return invalid('The signed bytes do not start at the beginning of the file.');
  for (let index = 0; index < ranges.length; index++) {
    const [start, end] = ranges[index];
    if (end > bytes.length) return invalid('The byte range runs past the end of the file.');
    if (index > 0 && start < ranges[index - 1][1]) return invalid('The parts of the byte range overlap or are out of order.');
  }
  // The only bytes left out between the parts must be the signature value itself, so nothing else can change unseen.
  if (ranges.length !== 2 || contents?.kind !== 'string' || ranges[0][1] !== contents.start || ranges[1][0] !== contents.end) {
    return invalid('The bytes left unsigned are not exactly the signature value, so other content could have been changed.');
  }
  const end = ranges[ranges.length - 1][1];
  if (end === bytes.length) {
    return { step: { status: 'pass', title: 'Signature covers the whole file' }, ranges, coversAll: true };
  }
  const later = revisionsAfter(bytes, end);
  const added = bytes.length - end;
  return {
    step: {
      status: 'warn',
      title: 'Changes were added after this signature',
      detail:
        `${describeBytes(added)} ${later > 0 ? `(${later} later revision${later === 1 ? '' : 's'}) ` : ''}follow the signed part of the file. ` +
        'The signature only vouches for the document as it was when signed; this tool does not show what the later changes do.',
    },
    ranges,
    coversAll: false,
  };
}

function signedBytes(bytes: Uint8Array, ranges: [number, number][]): Uint8Array {
  const total = ranges.reduce((sum, [start, end]) => sum + end - start, 0);
  const data = new Uint8Array(total);
  let at = 0;
  for (const [start, end] of ranges) {
    data.set(bytes.subarray(start, end), at);
    at += end - start;
  }
  return data;
}

function certificateInfo(certificate: Certificate): CertificateInfo {
  return {
    subject: formatName(certificate.subject),
    name: displayName(certificate.subject),
    issuer: formatName(certificate.issuer),
    notBefore: certificate.notBefore,
    notAfter: certificate.notAfter,
    serial: certificate.serialHex,
    key: describePublicKey(certificate.publicKey),
    sha256: certificateFingerprint(certificate),
    selfSigned: sameBytes(certificate.issuer.der, certificate.subject.der),
  };
}

/** The hash algorithm and value in an RFC 3161 TSTInfo's messageImprint. */
function readMessageImprint(tstInfo: Uint8Array): { hash: SignatureHash; value: Uint8Array } {
  const fields = sequenceOf(readElement(tstInfo), 'a timestamp');
  const [algorithm, value] = sequenceOf(fields[2], 'a message imprint');
  return { hash: digestAlgorithmFor(readAlgorithmIdentifier(algorithm).oid), value: readOctetString(value) };
}

type Integrity = { step: Step; content: Uint8Array | null };

/**
 * Compares the signed bytes with what the signature says they were. For detached signatures with signed attributes
 * that is the messageDigest attribute; adbe.pkcs7.sha1 signs a SHA-1 digest of the bytes as its content; a document
 * timestamp signs a TSTInfo whose message imprint is the digest.
 */
async function checkIntegrity(
  data: Uint8Array,
  subFilter: string | null,
  signedData: SignedData,
  signer: SignerInfo,
  digest: DigestBytes,
): Promise<Integrity> {
  const unchanged: Step = { status: 'pass', title: 'Document unchanged since signing' };
  const changed = (algorithm: string): Step => ({
    status: 'fail',
    title: 'Document changed since signing',
    detail: `The ${algorithm} digest of the signed bytes is not the one in the signature: the signed part of the file was altered.`,
  });
  if (subFilter === 'adbe.pkcs7.sha1') {
    const content = signedData.content;
    if (!content) {
      return { step: { status: 'fail', title: 'Signed content missing', detail: 'adbe.pkcs7.sha1 signatures must contain the SHA-1 digest of the document.' }, content: null };
    }
    const actual = await digest('SHA-1', data);
    return { step: sameBytes(actual, content) ? unchanged : changed('SHA-1'), content };
  }
  if (signedData.contentType === CMS_OID.tstInfo && signedData.content) {
    const imprint = readMessageImprint(signedData.content);
    const actual = await digest(imprint.hash, data);
    return { step: sameBytes(actual, imprint.value) ? unchanged : changed(imprint.hash), content: signedData.content };
  }
  if (signedData.content) {
    return {
      step: { status: 'fail', title: 'Signature is not detached', detail: 'The signature carries its own content instead of signing the document bytes.' },
      content: null,
    };
  }
  if (!signer.messageDigest) {
    // Without signed attributes the signature is over the bytes themselves; its check below covers the document.
    return {
      step: { status: 'unknown', title: 'Checked with the signature value', detail: 'The signature has no signed attributes, so it signs the document bytes directly.' },
      content: data,
    };
  }
  const hash = digestAlgorithmFor(signer.digestAlgorithm.oid);
  const actual = await digest(hash, data);
  return { step: sameBytes(actual, signer.messageDigest) ? unchanged : changed(hash), content: data };
}

function checkSignatureValue(signer: SignerInfo, certificate: Certificate | null, content: Uint8Array | null): Step {
  if (!certificate) {
    return {
      status: 'unknown',
      title: 'Signature value not checked',
      detail: "The signer's certificate is not included in the signature, so there is no key to check it with.",
    };
  }
  const hash = digestAlgorithmFor(signer.digestAlgorithm.oid);
  const message = signer.signedAttributes ?? content;
  if (!message) return { status: 'unknown', title: 'Signature value not checked', detail: 'There is no signed content to check.' };
  const valid = verifySignature({
    key: certificate.publicKey,
    algorithm: signer.signatureAlgorithm,
    digest: hash,
    message,
    signature: signer.signature,
  });
  return valid
    ? { status: 'pass', title: 'Signature value is valid', detail: "It was made with the private key of the signer's certificate." }
    : {
        status: 'fail',
        title: 'Signature value is not valid',
        detail: "It does not match the signed data and the public key in the signer's certificate.",
      };
}

/** For adbe.pkcs7.sha1 and timestamps the signed attributes must also carry the digest of the content they wrap. */
async function checkContentDigest(signer: SignerInfo, content: Uint8Array, digest: DigestBytes): Promise<Step | null> {
  if (!signer.messageDigest) return null;
  const hash = digestAlgorithmFor(signer.digestAlgorithm.oid);
  const actual = await digest(hash, content);
  if (sameBytes(actual, signer.messageDigest)) return null;
  return {
    status: 'fail',
    title: 'Signature value is not valid',
    detail: `The ${hash} digest in the signed attributes does not match the signed content.`,
  };
}

function messageFor(error: unknown): string {
  if (error instanceof UnsupportedAlgorithmError) return `${error.message}.`;
  if (error instanceof DerError) return `The signature value could not be read: ${error.message.charAt(0).toLowerCase()}${error.message.slice(1)}.`;
  throw error;
}

async function checkOne(bytes: Uint8Array, found: FoundSignature, digest: DigestBytes): Promise<SignatureReport> {
  const { dict, fieldName } = found;
  const subFilter = nameEntry(dict, 'SubFilter');
  const isTimestamp = nameEntry(dict, 'Type') === 'DocTimeStamp' || subFilter === 'ETSI.RFC3161';
  const claimedTimeText = textEntry(dict, 'M');
  const byteRange = dict.entries.get('ByteRange');
  const report: SignatureReport = {
    fieldName,
    signer: null,
    nameInPdf: textEntry(dict, 'Name'),
    claimedTime: claimedTimeText ? parsePdfDate(claimedTimeText) : null,
    claimedTimeText,
    signedAttributeTime: null,
    reason: textEntry(dict, 'Reason'),
    location: textEntry(dict, 'Location'),
    contactInfo: textEntry(dict, 'ContactInfo'),
    subFilter,
    isTimestamp,
    byteRange: byteRange?.kind === 'array' ? byteRange.items.map((item) => (item.kind === 'number' ? item.value : NaN)) : [],
    digestAlgorithm: null,
    signatureAlgorithm: null,
    hasTimestampToken: false,
    coverage: { status: 'unknown', title: 'Byte range not checked' },
    integrity: { status: 'unknown', title: 'Document not checked' },
    signatureValue: { status: 'unknown', title: 'Signature value not checked' },
    certificates: [],
    verdict: 'unknown',
  };
  report.signer = report.nameInPdf;

  const coverage = checkCoverage(bytes, dict);
  report.coverage = coverage.step;

  const contents = dict.entries.get('Contents');
  if (contents?.kind !== 'string') return report;
  if (subFilter && !SUPPORTED_SUB_FILTERS.includes(subFilter)) {
    report.integrity = {
      status: 'unknown',
      title: 'Signature format not supported',
      detail: `The sub-filter ${subFilter} is not one this tool reads (it reads ${SUPPORTED_SUB_FILTERS.join(', ')}).`,
    };
    return report;
  }

  let signedData: SignedData;
  try {
    signedData = parseSignedData(contents.bytes);
  } catch (error) {
    report.integrity = { status: 'fail', title: 'Signature value unreadable', detail: messageFor(error) };
    report.verdict = 'invalid';
    return report;
  }
  const signer = signedData.signers[0];
  const certificate = findSignerCertificate(signer, signedData.certificates);
  report.certificates = orderChain(certificate, signedData.certificates).map(certificateInfo);
  if (certificate) report.signer = displayName(certificate.subject);
  report.signedAttributeTime = signer.signingTime;
  report.hasTimestampToken = signer.hasTimestamp;
  report.digestAlgorithm = DIGEST_OID_NAMES[signer.digestAlgorithm.oid] ?? signer.digestAlgorithm.oid;
  report.signatureAlgorithm = signatureAlgorithmName(signer.signatureAlgorithm, report.digestAlgorithm);

  if (coverage.ranges) {
    try {
      const data = signedBytes(bytes, coverage.ranges);
      const integrity = await checkIntegrity(data, subFilter, signedData, signer, digest);
      report.integrity = integrity.step;
      const wrapped = integrity.content && integrity.content !== data ? await checkContentDigest(signer, integrity.content, digest) : null;
      report.signatureValue = wrapped ?? checkSignatureValue(signer, certificate, integrity.content);
    } catch (error) {
      const message = messageFor(error);
      if (report.integrity.status === 'unknown' && report.integrity.title === 'Document not checked') {
        report.integrity = { status: 'unknown', title: 'Document not checked', detail: message };
      }
      report.signatureValue = { status: 'unknown', title: 'Signature value not checked', detail: message };
    }
  } else {
    report.integrity = { status: 'unknown', title: 'Document not checked', detail: 'The byte range is not valid.' };
  }

  const steps = [report.coverage, report.integrity, report.signatureValue];
  if (steps.some((step) => step.status === 'fail')) report.verdict = 'invalid';
  else if (report.integrity.status === 'pass' && report.signatureValue.status === 'pass') {
    report.verdict = coverage.coversAll ? 'valid' : 'valid-earlier-revision';
  } else if (report.integrity.status === 'unknown' && report.signatureValue.status === 'pass') {
    report.verdict = coverage.coversAll ? 'valid' : 'valid-earlier-revision';
  }
  return report;
}

const DIGEST_OID_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(DIGEST_OIDS).map(([name, oid]) => [oid, name]),
);

/**
 * Finds and checks every signature in a PDF. `digest` hashes the signed bytes (on the device, natively); `pause` is
 * awaited between signatures so the screen can update.
 */
export async function checkPdf(
  bytes: Uint8Array,
  digest: DigestBytes,
  pause: () => Promise<void> = async () => {},
): Promise<CheckResult> {
  if (bytes.length > MAX_FILE_BYTES) {
    return { kind: 'error', message: `This file is ${describeBytes(bytes.length)}. The largest file this tool reads is ${MAX_FILE_LABEL}.` };
  }
  if (!isPdf(bytes)) return { kind: 'error', message: 'This is not a PDF file: it does not start with a PDF header.' };
  if (findToken(bytes, '/Encrypt').length > 0) {
    return {
      kind: 'error',
      message: 'This PDF is encrypted. The tool cannot read the signature details of encrypted PDFs; open it in a PDF reader instead.',
    };
  }
  const found = findSignatures(bytes);
  if (found.length === 0) {
    const fields = findToken(bytes, '/Sig').length;
    return {
      kind: 'error',
      message:
        fields > 0
          ? 'This PDF has no digital signatures. It may have empty signature fields waiting to be signed.'
          : 'This PDF has no digital signatures.',
    };
  }
  const signatures: SignatureReport[] = [];
  for (const signature of found) {
    await pause();
    signatures.push(await checkOne(bytes, signature, digest));
  }
  return { kind: 'checked', fileSize: bytes.length, signatures };
}

/** A date in UTC, such as "2026-01-02 08:30:00 UTC". */
export function formatUtc(date: Date): string {
  return `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

/** A file size for messages, such as "13.2 KB". */
export function formatFileSize(count: number): string {
  return describeBytes(count);
}

/** A short verdict for a signature, for a list of signatures. */
export function verdictLabel(verdict: SignatureReport['verdict']): string {
  switch (verdict) {
    case 'valid':
      return 'Valid, covers the whole file';
    case 'valid-earlier-revision':
      return 'Valid for an earlier version of the file';
    case 'invalid':
      return 'Not valid';
    case 'unknown':
      return 'Could not be fully checked';
  }
}
