/**
 * Makes the signed test PDFs in this folder. They are tiny documents written by this script and signed with
 * throwaway keys and self-made certificates that exist only while it runs; nothing here is a real document.
 *
 * Run from the repository root (needs `openssl` with the `cms` command; LibreSSL 3.3 as shipped with macOS works):
 *
 *   node src/tools/pdf-signature-checker/fixtures/make-fixtures.mjs
 *
 * For each signature it writes the signed byte ranges to a file, signs them with `openssl cms -sign -binary` (detached,
 * DER, with signed attributes), puts the result in /Contents and checks it with `openssl cms -verify -noverify`.
 *
 * - rsa.pdf: one RSA 2048 PKCS#1 v1.5 signature, SHA-256, adbe.pkcs7.detached, self-signed certificate.
 * - ecdsa.pdf: one ECDSA P-256 signature, SHA-256, adbe.pkcs7.detached, by a certificate issued by a test CA whose
 *   certificate is included too (a chain of two).
 * - two-signatures.pdf: an RSA-PSS SHA-256 signature, then an incremental update with an ECDSA P-384 SHA-384 one.
 * - sha1.pdf: adbe.pkcs7.sha1, where the signed content is the SHA-1 digest of the byte ranges (RSA, SHA-256).
 * - modified.pdf: rsa.pdf with one letter of the page text changed after signing.
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'pdf-sig-fixtures-'));
const CONTENTS_HEX = 12000;

function openssl(...args) {
  return execFileSync('openssl', args, { cwd: work, stdio: ['ignore', 'pipe', 'pipe'] });
}

writeFileSync(
  join(work, 'openssl.cnf'),
  [
    '[req]',
    'distinguished_name = dn',
    '[dn]',
    '[ca]',
    'basicConstraints = critical, CA:TRUE',
    'keyUsage = critical, keyCertSign, cRLSign',
    'subjectKeyIdentifier = hash',
    '[leaf]',
    'basicConstraints = CA:FALSE',
    'keyUsage = critical, digitalSignature, nonRepudiation',
    'subjectKeyIdentifier = hash',
    'authorityKeyIdentifier = keyid',
    '',
  ].join('\n'),
);

function selfSigned(name, keyArgs, subject) {
  if (keyArgs[0] === 'ec') {
    openssl('ecparam', '-name', keyArgs[1], '-genkey', '-noout', '-out', `${name}.key`);
    openssl('req', '-x509', '-new', '-key', `${name}.key`, '-out', `${name}.crt`, '-days', '3650', '-sha256',
      '-subj', subject, '-config', 'openssl.cnf', '-extensions', 'leaf');
  } else {
    openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.crt`,
      '-days', '3650', '-sha256', '-subj', subject, '-config', 'openssl.cnf', '-extensions', keyArgs[1] ?? 'leaf');
  }
}

selfSigned('rsa', ['rsa'], '/C=XX/O=Example Test Org/CN=Test Signer RSA');
selfSigned('p384', ['ec', 'secp384r1'], '/C=XX/O=Example Test Org/CN=Test Signer P-384');
selfSigned('ca', ['rsa', 'ca'], '/C=XX/O=Example Test Org/CN=Example Test CA');
openssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', 'p256.key');
openssl('req', '-new', '-key', 'p256.key', '-out', 'p256.csr', '-subj', '/C=XX/O=Example Test Org/CN=Test Signer P-256',
  '-config', 'openssl.cnf');
openssl('x509', '-req', '-in', 'p256.csr', '-CA', 'ca.crt', '-CAkey', 'ca.key', '-set_serial', '0x5A17C0DE', '-days',
  '3650', '-sha256', '-extfile', 'openssl.cnf', '-extensions', 'leaf', '-out', 'p256.crt');

const latin1 = (text) => Buffer.from(text, 'latin1');

/** Writes objects after `base` with a classic cross-reference section; returns the new file. */
function appendRevision(base, objects, { root, size, prev, info }) {
  const parts = [base];
  let offset = base.length;
  const offsets = new Map();
  for (const [number, body] of objects) {
    const text = latin1(`${number} 0 obj\n${body}\nendobj\n`);
    offsets.set(number, offset);
    parts.push(text);
    offset += text.length;
  }
  const numbers = [...offsets.keys()].sort((a, b) => a - b);
  let xref = 'xref\n';
  if (prev === undefined) xref += '0 1\n0000000000 65535 f \n';
  for (const number of numbers) {
    xref += `${number} 1\n${String(offsets.get(number)).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${size} /Root ${root} 0 R${info ? ` /Info ${info} 0 R` : ''}${
    prev === undefined ? '' : ` /Prev ${prev}`
  } >>\nstartxref\n${offset}\n%%EOF\n`;
  parts.push(latin1(xref + trailer));
  return { bytes: Buffer.concat(parts), xref: offset };
}

function basePdf() {
  const text = 'BT /F1 18 Tf 72 720 Td (Sample document for signature tests) Tj ET';
  return appendRevision(
    latin1('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n'),
    [
      [1, '<< /Type /Catalog /Pages 2 0 R >>'],
      [2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
      [3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>'],
      [4, `<< /Length ${text.length} >>\nstream\n${text}\nendstream`],
      [5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'],
    ],
    { root: 1, size: 6 },
  );
}

const BYTE_RANGE_PLACEHOLDER = '/ByteRange [0 0000000000 0000000000 0000000000]';

/**
 * Adds a signature as an incremental update: the signature dictionary, its field, and a catalog with the AcroForm
 * listing every field so far. `sign(data)` returns the DER CMS for the byte-range data.
 */
function addSignature(pdf, { fields, nextObject, subFilter, name, reason, location, time, sign }) {
  const sigNumber = nextObject;
  const fieldNumber = nextObject + 1;
  const allFields = [...fields, fieldNumber];
  const placeholderContents = '0'.repeat(CONTENTS_HEX);
  const sigDict =
    `<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /${subFilter} ${BYTE_RANGE_PLACEHOLDER} ` +
    `/Contents <${placeholderContents}> /Name ${name} /M (${time})` +
    (reason ? ` /Reason ${reason}` : '') +
    (location ? ` /Location ${location}` : '') +
    ' >>';
  const { bytes } = appendRevision(
    pdf.bytes,
    [
      [1, `<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [${allFields.map((n) => `${n} 0 R`).join(' ')}] /SigFlags 3 >> >>`],
      [sigNumber, sigDict],
      [fieldNumber, `<< /FT /Sig /T (Signature${allFields.length}) /V ${sigNumber} 0 R /Type /Annot /Subtype /Widget /Rect [0 0 0 0] /F 132 /P 3 0 R >>`],
    ],
    { root: 1, size: fieldNumber + 1, prev: pdf.xref },
  );
  const text = bytes.toString('latin1');
  const contentsAt = text.indexOf(`/Contents <${placeholderContents}>`, pdf.bytes.length) + '/Contents '.length;
  const contentsEnd = contentsAt + CONTENTS_HEX + 2;
  const range = [0, contentsAt, contentsEnd, bytes.length - contentsEnd];
  const rangeText = `/ByteRange [${range.map((n, i) => (i === 0 ? '0' : String(n).padStart(10, '0'))).join(' ')}]`;
  const rangeAt = text.indexOf(BYTE_RANGE_PLACEHOLDER, pdf.bytes.length);
  bytes.write(rangeText, rangeAt, 'latin1');
  const data = Buffer.concat([bytes.subarray(0, contentsAt), bytes.subarray(contentsEnd)]);
  const der = sign(data);
  const hex = der.toString('hex').toUpperCase();
  if (hex.length > CONTENTS_HEX) throw new Error('Signature too long for the placeholder');
  bytes.write(hex, contentsAt + 1, 'latin1');
  const xrefAt = Number(text.slice(text.lastIndexOf('startxref') + 10).trim().split(/\s/)[0]);
  return { bytes, xref: xrefAt, fields: allFields, nextObject: fieldNumber + 1 };
}

function cmsSigner(name, { md = 'sha256', pss = false, certfile, sha1Content = false } = {}) {
  return (data) => {
    const content = sha1Content ? createHash('sha1').update(data).digest() : data;
    writeFileSync(join(work, 'data.bin'), content);
    const args = ['cms', '-sign', '-binary', '-in', 'data.bin', '-signer', `${name}.crt`, '-inkey', `${name}.key`,
      '-outform', 'DER', '-out', 'sig.der', '-md', md];
    if (pss) args.push('-keyopt', 'rsa_padding_mode:pss');
    if (certfile) args.push('-certfile', certfile);
    if (sha1Content) args.push('-nodetach');
    openssl(...args);
    const verify = ['cms', '-verify', '-noverify', '-binary', '-inform', 'DER', '-in', 'sig.der', '-out', 'out.bin'];
    if (!sha1Content) verify.push('-content', 'data.bin');
    openssl(...verify);
    return readFileSync(join(work, 'sig.der'));
  };
}

const first = { fields: [], nextObject: 6 };
const common = { time: "D:20260101120000+00'00'", reason: '(Testing)', location: '(Test lab)' };

const rsa = addSignature(basePdf(), {
  ...first, ...common, subFilter: 'adbe.pkcs7.detached', name: '(Test Signer RSA)', sign: cmsSigner('rsa'),
});
writeFileSync(join(here, 'rsa.pdf'), rsa.bytes);

const ecdsa = addSignature(basePdf(), {
  ...first, ...common, subFilter: 'adbe.pkcs7.detached', name: '(Test Signer P-256)', reason: undefined,
  sign: cmsSigner('p256', { certfile: 'ca.crt' }),
});
writeFileSync(join(here, 'ecdsa.pdf'), ecdsa.bytes);

const pss = addSignature(basePdf(), {
  ...first, ...common, subFilter: 'adbe.pkcs7.detached', name: '(Test Signer RSA)', reason: '(First approval)',
  sign: cmsSigner('rsa', { pss: true }),
});
const two = addSignature(pss, {
  ...common, fields: pss.fields, nextObject: pss.nextObject, subFilter: 'adbe.pkcs7.detached',
  // A UTF-16BE name with a byte order mark, as PDF writers use for text outside PDFDocEncoding.
  name: '<FEFF00540065007300740020005300690067006E00E900720020' + '0050002D003300380034>',
  time: "D:20260102093000+01'00'", reason: '(Second approval)', location: undefined,
  sign: cmsSigner('p384', { md: 'sha384' }),
});
writeFileSync(join(here, 'two-signatures.pdf'), two.bytes);

const sha1 = addSignature(basePdf(), {
  ...first, ...common, subFilter: 'adbe.pkcs7.sha1', name: '(Test Signer RSA)', sign: cmsSigner('rsa', { sha1Content: true }),
});
writeFileSync(join(here, 'sha1.pdf'), sha1.bytes);

const modified = Buffer.from(rsa.bytes);
const at = modified.indexOf('signature tests');
modified.write('S', at, 'latin1');
writeFileSync(join(here, 'modified.pdf'), modified);

rmSync(work, { recursive: true, force: true });
console.log('Wrote rsa.pdf, ecdsa.pdf, two-signatures.pdf, sha1.pdf, modified.pdf');
