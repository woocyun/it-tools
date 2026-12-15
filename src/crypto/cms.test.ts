/**
 * CMS and X.509 parsing, checked against OpenSSL (which signs the messages) and Node's X509Certificate (which reads the
 * certificates independently). Keys and certificates are made fresh in a temporary folder for each run.
 */

import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readElement } from '@/encoding/der-reader';

import { CMS_OID, findSignerCertificate, parseSignedData } from './cms';
import { digestAlgorithmFor, verifySignature } from './verify-signature';
import { certificateFingerprint, describePublicKey, displayName, formatName, orderChain, parseCertificate } from './x509';

const work = mkdtempSync(join(tmpdir(), 'cms-test-'));
const openssl = (...args: string[]) => execFileSync('openssl', args, { cwd: work, stdio: ['ignore', 'pipe', 'pipe'] });
const content = new TextEncoder().encode('Content signed in the tests\n');

beforeAll(() => {
  writeFileSync(
    join(work, 'openssl.cnf'),
    '[req]\ndistinguished_name = dn\n[dn]\n[ext]\nbasicConstraints = CA:TRUE\nsubjectKeyIdentifier = hash\n',
  );
  writeFileSync(join(work, 'content.txt'), content);
  openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'rsa.key', '-out', 'rsa.pem', '-days', '30', '-sha256',
    '-subj', '/C=XX/O=Test, Org/CN=RSA Test', '-config', 'openssl.cnf', '-extensions', 'ext');
  openssl('ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', 'ec.key');
  openssl('req', '-x509', '-new', '-key', 'ec.key', '-out', 'ec.pem', '-days', '30', '-sha384',
    '-subj', '/CN=EC Test', '-config', 'openssl.cnf', '-extensions', 'ext');
});

afterAll(() => rmSync(work, { recursive: true, force: true }));

function signCms(signer: 'rsa' | 'ec', ...options: string[]): Uint8Array {
  openssl('cms', '-sign', '-binary', '-in', 'content.txt', '-signer', `${signer}.pem`, '-inkey', `${signer}.key`,
    '-outform', 'DER', '-out', 'out.der', ...options);
  return readFileSync(join(work, 'out.der'));
}

function pemCertificate(name: string): Uint8Array {
  return new X509Certificate(readFileSync(join(work, `${name}.pem`))).raw;
}

function checkSigner(bytes: Uint8Array) {
  const signedData = parseSignedData(bytes);
  const [signer] = signedData.signers;
  const certificate = findSignerCertificate(signer, signedData.certificates);
  if (!certificate) throw new Error('No signer certificate');
  const hash = digestAlgorithmFor(signer.digestAlgorithm.oid);
  const message = signer.signedAttributes ?? content;
  if (signer.messageDigest) {
    expect(Buffer.from(signer.messageDigest).toString('hex')).toBe(createHash(hash.replace('-', '').toLowerCase()).update(content).digest('hex'));
  }
  return {
    signedData,
    signer,
    certificate,
    valid: verifySignature({ key: certificate.publicKey, algorithm: signer.signatureAlgorithm, digest: hash, message, signature: signer.signature }),
  };
}

describe('parseCertificate', () => {
  it.each(['rsa', 'ec'])('reads the %s certificate as Node does', (name) => {
    const der = pemCertificate(name);
    const certificate = parseCertificate(readElement(der));
    const node = new X509Certificate(der);
    expect(certificate.serial.toString(16).toUpperCase()).toBe(node.serialNumber.replace(/^0+/, ''));
    expect(certificate.notBefore.getTime()).toBe(new Date(node.validFrom).getTime());
    expect(certificate.notAfter.getTime()).toBe(new Date(node.validTo).getTime());
    expect(certificateFingerprint(certificate)).toBe(node.fingerprint256);
    const details = node.publicKey.asymmetricKeyDetails;
    if (name === 'rsa') {
      expect(describePublicKey(certificate.publicKey)).toBe(`RSA ${details?.modulusLength}-bit`);
      expect(formatName(certificate.subject)).toBe('CN=RSA Test, O=Test\\, Org, C=XX');
      expect(displayName(certificate.subject)).toBe('RSA Test');
    } else {
      expect(describePublicKey(certificate.publicKey)).toBe('ECDSA P-384');
      expect(formatName(certificate.issuer)).toBe('CN=EC Test');
    }
    expect(certificate.subjectKeyIdentifier).not.toBeNull();
    expect(node.subject.replace(/\n/g, ', ')).toContain(certificate.subject.attributes.at(-1)?.value);
  });

  it('orders a chain from the signer up', () => {
    const rsa = parseCertificate(readElement(pemCertificate('rsa')));
    const ec = parseCertificate(readElement(pemCertificate('ec')));
    expect(orderChain(ec, [rsa, ec])).toEqual([ec, rsa]);
    expect(orderChain(null, [rsa, ec])).toEqual([rsa, ec]);
  });
});

describe('parseSignedData', () => {
  it('reads a detached RSA signature with signed attributes', () => {
    const { signedData, signer, certificate, valid } = checkSigner(signCms('rsa', '-md', 'sha256'));
    expect(signedData.content).toBeNull();
    expect(signedData.contentType).toBe(CMS_OID.data);
    expect(signer.signerId.kind).toBe('issuer-and-serial');
    expect(signer.contentType).toBe(CMS_OID.data);
    expect(signer.signingTime).toBeInstanceOf(Date);
    expect(displayName(certificate.subject)).toBe('RSA Test');
    expect(valid).toBe(true);
  });

  it('finds the signer by subject key identifier', () => {
    const { signer, valid } = checkSigner(signCms('ec', '-md', 'sha384', '-keyid'));
    expect(signer.signerId.kind).toBe('key-id');
    expect(valid).toBe(true);
  });

  it('reads a signature without signed attributes', () => {
    const { signer, valid } = checkSigner(signCms('rsa', '-noattr'));
    expect(signer.signedAttributes).toBeNull();
    expect(signer.messageDigest).toBeNull();
    expect(valid).toBe(true);
  });

  it('reads attached content and RSA-PSS', () => {
    const { signedData, valid } = checkSigner(signCms('rsa', '-nodetach', '-keyopt', 'rsa_padding_mode:pss'));
    expect(Array.from(signedData.content ?? [])).toEqual(Array.from(content));
    expect(valid).toBe(true);
  });

  it('cannot find a signer certificate that was left out', () => {
    const signedData = parseSignedData(signCms('rsa', '-nocerts'));
    expect(signedData.certificates).toEqual([]);
    expect(findSignerCertificate(signedData.signers[0], signedData.certificates)).toBeNull();
  });

  it('ignores zero padding after the message, as in PDF signatures', () => {
    const bytes = signCms('rsa');
    const padded = new Uint8Array(bytes.length + 100);
    padded.set(bytes);
    expect(checkSigner(padded).valid).toBe(true);
  });

  it('rejects messages that are not SignedData or are cut short', () => {
    const bytes = signCms('rsa');
    expect(() => parseSignedData(bytes.subarray(0, bytes.length - 10))).toThrow('past the end');
    expect(() => parseSignedData(Uint8Array.of(0x30, 0x0b, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x01))).toThrow(
      'not SignedData',
    );
    expect(() => parseSignedData(new Uint8Array(20))).toThrow();
  });
});
