/**
 * The PDFs in fixtures/ were made by fixtures/make-fixtures.mjs: tiny documents written by that script and signed
 * with `openssl cms -sign` using throwaway keys and self-made certificates. See that script for what each holds.
 * Every signature is also checked here with `openssl cms -verify -noverify`, independently of this code.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { DigestBytes } from '@/crypto/hmac';
import { readElement } from '@/encoding/der-reader';

import {
  MAX_FILE_BYTES,
  checkPdf,
  findSignatures,
  formatFileSize,
  formatUtc,
  verdictLabel,
  type CheckResult,
  type SignatureReport,
} from './pdf-signature-checker';

const NODE_HASH = { MD5: 'md5', 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-384': 'sha384', 'SHA-512': 'sha512' } as const;
const digest: DigestBytes = async (algorithm, data) => createHash(NODE_HASH[algorithm]).update(data).digest();

const fixture = (name: string) => new Uint8Array(readFileSync(join(__dirname, 'fixtures', `${name}.pdf`)));
const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');
const fromLatin1 = (text: string) => new Uint8Array(Buffer.from(text, 'latin1'));

/** Replaces the one occurrence of `from` with `to`, which must be the same length so offsets stay put. */
function patch(bytes: Uint8Array, from: string, to: string, all = false): Uint8Array {
  expect(to.length).toBe(from.length);
  const text = latin1(bytes);
  expect(text.includes(from)).toBe(true);
  return fromLatin1(all ? text.split(from).join(to) : text.replace(from, to));
}

async function signaturesOf(bytes: Uint8Array): Promise<SignatureReport[]> {
  const result = await checkPdf(bytes, digest);
  if (result.kind !== 'checked') throw new Error(result.message);
  return result.signatures;
}

async function errorOf(bytes: Uint8Array): Promise<string> {
  const result: CheckResult = await checkPdf(bytes, digest);
  if (result.kind !== 'error') throw new Error('Expected an error');
  return result.message;
}

const statuses = (report: SignatureReport) => [report.coverage.status, report.integrity.status, report.signatureValue.status];

describe('signed fixtures', () => {
  it('checks an RSA PKCS#1 v1.5 signature', async () => {
    const [report] = await signaturesOf(fixture('rsa'));
    expect(report).toMatchObject({
      fieldName: 'Signature1',
      signer: 'Test Signer RSA',
      nameInPdf: 'Test Signer RSA',
      claimedTimeText: "D:20260101120000+00'00'",
      reason: 'Testing',
      location: 'Test lab',
      subFilter: 'adbe.pkcs7.detached',
      digestAlgorithm: 'SHA-256',
      signatureAlgorithm: 'RSA PKCS#1 v1.5 with SHA-256',
      verdict: 'valid',
    });
    expect(report.claimedTime?.toISOString()).toBe('2026-01-01T12:00:00.000Z');
    expect(report.signedAttributeTime).toBeInstanceOf(Date);
    expect(report.coverage.title).toBe('Signature covers the whole file');
    expect(report.integrity.title).toBe('Document unchanged since signing');
    expect(report.signatureValue.title).toBe('Signature value is valid');
    expect(report.certificates).toHaveLength(1);
    expect(report.certificates[0]).toMatchObject({
      name: 'Test Signer RSA',
      subject: 'CN=Test Signer RSA, O=Example Test Org, C=XX',
      key: 'RSA 2048-bit',
      selfSigned: true,
    });
    expect(report.certificates[0].sha256).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });

  it('checks an ECDSA P-256 signature and orders its two-certificate chain', async () => {
    const [report] = await signaturesOf(fixture('ecdsa'));
    expect(report).toMatchObject({ signer: 'Test Signer P-256', reason: null, signatureAlgorithm: 'ECDSA with SHA-256', verdict: 'valid' });
    expect(report.certificates.map((certificate) => [certificate.name, certificate.key, certificate.selfSigned])).toEqual([
      ['Test Signer P-256', 'ECDSA P-256', false],
      ['Example Test CA', 'RSA 2048-bit', true],
    ]);
    expect(report.certificates[0]).toMatchObject({ serial: '5A:17:C0:DE', issuer: 'CN=Example Test CA, O=Example Test Org, C=XX' });
  });

  it('checks two signatures and sees the changes after the first', async () => {
    const [first, second] = await signaturesOf(fixture('two-signatures'));
    expect(first).toMatchObject({ fieldName: 'Signature1', reason: 'First approval', signatureAlgorithm: 'RSA-PSS with SHA-256' });
    expect(statuses(first)).toEqual(['warn', 'pass', 'pass']);
    expect(first.coverage.title).toBe('Changes were added after this signature');
    expect(first.coverage.detail).toMatch(/^12\.\d KB \(1 later revision\) follow the signed part/);
    expect(first.verdict).toBe('valid-earlier-revision');
    expect(second).toMatchObject({
      fieldName: 'Signature2',
      signer: 'Test Signer P-384',
      nameInPdf: 'Test Signér P-384',
      signatureAlgorithm: 'ECDSA with SHA-384',
      digestAlgorithm: 'SHA-384',
      verdict: 'valid',
    });
    expect(second.claimedTime?.toISOString()).toBe('2026-01-02T08:30:00.000Z');
    expect(statuses(second)).toEqual(['pass', 'pass', 'pass']);
  });

  it('checks an adbe.pkcs7.sha1 signature, whose content is the SHA-1 digest of the document', async () => {
    const [report] = await signaturesOf(fixture('sha1'));
    expect(report).toMatchObject({ subFilter: 'adbe.pkcs7.sha1', verdict: 'valid' });
    expect(statuses(report)).toEqual(['pass', 'pass', 'pass']);
  });

  it('sees a document changed after signing', async () => {
    const [report] = await signaturesOf(fixture('modified'));
    expect(report.integrity).toMatchObject({ status: 'fail', title: 'Document changed since signing' });
    expect(report.integrity.detail).toContain('SHA-256 digest of the signed bytes');
    // The signature itself still matches its signed attributes; only the document differs.
    expect(report.signatureValue.status).toBe('pass');
    expect(report.verdict).toBe('invalid');
  });

  it('sees a changed adbe.pkcs7.sha1 document', async () => {
    const [report] = await signaturesOf(patch(fixture('sha1'), 'signature tests', 'signature tesTs'));
    expect(report.integrity).toMatchObject({ status: 'fail', detail: expect.stringContaining('SHA-1') });
  });

  it('agrees with openssl cms -verify', async () => {
    const work = mkdtempSync(join(tmpdir(), 'pdf-signature-test-'));
    try {
      for (const name of ['rsa', 'ecdsa', 'two-signatures', 'sha1', 'modified']) {
        const bytes = fixture(name);
        const reports = await signaturesOf(bytes);
        const found = findSignatures(bytes);
        expect(found).toHaveLength(reports.length);
        found.forEach(({ dict }, index) => {
          const contents = dict.entries.get('Contents');
          if (contents?.kind !== 'string') throw new Error('No contents');
          const [a, b, c, d] = reports[index].byteRange;
          const data = Buffer.concat([bytes.subarray(a, a + b), bytes.subarray(c, c + d)]);
          writeFileSync(join(work, 'signature.der'), contents.bytes.subarray(0, readElement(contents.bytes).end));
          writeFileSync(join(work, 'data.bin'), data);
          const sha1 = reports[index].subFilter === 'adbe.pkcs7.sha1';
          const result = spawnSync(
            'openssl',
            ['cms', '-verify', '-noverify', '-binary', '-inform', 'DER', '-in', 'signature.der', '-out', 'out.bin', ...(sha1 ? [] : ['-content', 'data.bin'])],
            { cwd: work },
          );
          let opensslValid = result.status === 0;
          if (sha1 && opensslValid) {
            opensslValid = createHash('sha1').update(data).digest().equals(readFileSync(join(work, 'out.bin')));
          }
          expect([name, index, opensslValid]).toEqual([name, index, reports[index].verdict !== 'invalid']);
        });
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });
});

describe('problems in signatures', () => {
  it('rejects a byte range that leaves out more than the signature value', async () => {
    const text = latin1(fixture('rsa'));
    const range = /\/ByteRange \[0 (\d{10}) /.exec(text);
    if (!range) throw new Error('No byte range');
    const shorter = String(Number(range[1]) - 1).padStart(10, '0');
    const [report] = await signaturesOf(patch(fixture('rsa'), range[0], `/ByteRange [0 ${shorter} `));
    expect(report.coverage).toMatchObject({ status: 'fail', title: 'Byte range is not valid' });
    expect(report.coverage.detail).toContain('not exactly the signature value');
    expect(report.verdict).toBe('invalid');
  });

  it('reports a signature value it cannot read', async () => {
    const text = latin1(fixture('rsa'));
    const start = text.indexOf('/Contents <') + '/Contents <'.length;
    const broken = fromLatin1(`${text.slice(0, start)}FFFF${text.slice(start + 4)}`);
    const [report] = await signaturesOf(broken);
    expect(report.integrity).toMatchObject({ status: 'fail', title: 'Signature value unreadable' });
    expect(report.integrity.detail).toMatch(/^The signature value could not be read: /);
    expect(report.verdict).toBe('invalid');
  });

  it('names a digest algorithm it does not support', async () => {
    // SHA-256's identifier changed to SHA-224's inside the signature value, which the byte range leaves out.
    const [report] = await signaturesOf(patch(fixture('rsa'), '0609608648016503040201', '0609608648016503040204', true));
    expect(report.integrity).toMatchObject({ status: 'unknown', detail: 'The digest algorithm SHA-224 is not supported.' });
    expect(report.signatureValue.status).toBe('unknown');
    expect(report.verdict).toBe('unknown');
  });

  it('names a sub-filter it does not read', async () => {
    const [report] = await signaturesOf(patch(fixture('rsa'), '/adbe.pkcs7.detached', '/adbe.x509.rsa_sha1 '));
    expect(report.integrity.title).toBe('Signature format not supported');
    expect(report.integrity.detail).toContain('adbe.x509.rsa_sha1');
  });

  it('finds a signature written directly in its field, with the field name', async () => {
    const contents = '0'.repeat(64);
    const head = '%PDF-1.7\n4 0 obj\n<< /FT /Sig /T (Direct) /V << /Type /Sig /SubFilter /adbe.pkcs7.detached /ByteRange [0 ';
    const placeholder = 'AAAAAAAAAA BBBBBBBBBB CCCCCCCCCC';
    let text = `${head}${placeholder}] /Contents <${contents}> >> >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`;
    const gapStart = text.indexOf('<0');
    const gapEnd = gapStart + contents.length + 2;
    const numbers = [gapStart, gapEnd, text.length - gapEnd].map((n) => String(n).padStart(10, '0')).join(' ');
    text = text.replace(placeholder, numbers);
    const [report] = await signaturesOf(fromLatin1(text));
    expect(report.fieldName).toBe('Direct');
    expect(report.coverage.status).toBe('pass');
    expect(report.integrity.title).toBe('Signature value unreadable');
  });
});

describe('files that cannot be checked', () => {
  it('rejects files over the size limit', async () => {
    expect(await errorOf(new Uint8Array(MAX_FILE_BYTES + 1))).toBe('This file is 20.0 MB. The largest file this tool reads is 20 MB.');
  });

  it('rejects files that are not PDFs', async () => {
    expect(await errorOf(fromLatin1('Just some text'))).toMatch(/^This is not a PDF file/);
  });

  it('rejects encrypted PDFs', async () => {
    const encrypted = fromLatin1(`${latin1(fixture('rsa'))}trailer\n<< /Size 10 /Root 1 0 R /Encrypt 9 0 R >>\n`);
    expect(await errorOf(encrypted)).toMatch(/^This PDF is encrypted/);
  });

  it('says when a PDF has no signatures', async () => {
    const text = latin1(fixture('rsa'));
    const unsigned = fromLatin1(text.slice(0, text.indexOf('%%EOF') + 6));
    expect(await errorOf(unsigned)).toBe('This PDF has no digital signatures.');
    const emptyField = fromLatin1(`${latin1(unsigned)}9 0 obj\n<< /FT /Sig /T (Empty) >>\nendobj\n`);
    expect(await errorOf(emptyField)).toMatch(/empty signature fields/);
  });

  it('pauses between signatures so the screen can update', async () => {
    const pause = jest.fn(async () => {});
    await checkPdf(fixture('two-signatures'), digest, pause);
    expect(pause).toHaveBeenCalledTimes(2);
  });
});

describe('formatting', () => {
  it('formats dates, sizes and verdicts', () => {
    expect(formatUtc(new Date(Date.UTC(2026, 0, 2, 8, 30)))).toBe('2026-01-02 08:30:00 UTC');
    expect([formatFileSize(1), formatFileSize(1000), formatFileSize(13_517), formatFileSize(5 * 1024 * 1024)]).toEqual([
      '1 byte',
      '1000 bytes',
      '13.2 KB',
      '5.0 MB',
    ]);
    expect(verdictLabel('valid-earlier-revision')).toBe('Valid for an earlier version of the file');
  });
});
