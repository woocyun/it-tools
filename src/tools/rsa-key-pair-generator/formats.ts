import { bigIntToBytes, bitLength } from '@/crypto/bigint';
import type { DigestBytes } from '@/crypto/hmac';
import { bytesToBase64 } from '@/encoding/base64';
import {
  concatBytes,
  derBitString,
  derInteger,
  derNull,
  derObjectIdentifier,
  derOctetString,
  derSequence,
} from '@/encoding/der';
import { toPem } from '@/encoding/pem';

import type { RsaPrivateKey } from './rsa';

/** rsaEncryption, RFC 8017 appendix A.1. */
const RSA_ENCRYPTION = '1.2.840.113549.1.1.1';

/** The AlgorithmIdentifier for RSA keys: the OID with NULL parameters. */
function rsaAlgorithm(): Uint8Array {
  return derSequence(derObjectIdentifier(RSA_ENCRYPTION), derNull());
}

/** RSAPrivateKey (PKCS #1, RFC 8017 appendix A.1.2), version 0 for a two-prime key. */
export function pkcs1PrivateKeyDer(key: RsaPrivateKey): Uint8Array {
  return derSequence(
    derInteger(0n),
    derInteger(key.n),
    derInteger(key.e),
    derInteger(key.d),
    derInteger(key.p),
    derInteger(key.q),
    derInteger(key.dp),
    derInteger(key.dq),
    derInteger(key.qInv),
  );
}

/** PrivateKeyInfo (PKCS #8, RFC 5208 section 5) wrapping the PKCS #1 key. */
export function pkcs8PrivateKeyDer(key: RsaPrivateKey): Uint8Array {
  return derSequence(derInteger(0n), rsaAlgorithm(), derOctetString(pkcs1PrivateKeyDer(key)));
}

/** SubjectPublicKeyInfo (RFC 5280 section 4.1) holding RSAPublicKey (RFC 8017 appendix A.1.1). */
export function spkiPublicKeyDer(key: Pick<RsaPrivateKey, 'n' | 'e'>): Uint8Array {
  return derSequence(rsaAlgorithm(), derBitString(derSequence(derInteger(key.n), derInteger(key.e))));
}

/** The private key as OpenSSL writes it by default: PKCS #8 in PEM, "BEGIN PRIVATE KEY". */
export function privateKeyPem(key: RsaPrivateKey): string {
  return toPem('PRIVATE KEY', pkcs8PrivateKeyDer(key));
}

/** The public key as SubjectPublicKeyInfo in PEM, "BEGIN PUBLIC KEY". */
export function publicKeyPem(key: Pick<RsaPrivateKey, 'n' | 'e'>): string {
  return toPem('PUBLIC KEY', spkiPublicKeyDer(key));
}

/** An SSH "string" (RFC 4251 section 5): a four-byte big-endian length, then the bytes. */
function sshString(bytes: Uint8Array): Uint8Array {
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, bytes.length);
  return concatBytes(length, bytes);
}

/** An SSH "mpint" (RFC 4251 section 5) of a non-negative number: two's complement, so a leading zero if needed. */
function sshMpint(value: bigint): Uint8Array {
  if (value === 0n) return sshString(new Uint8Array(0));
  const bytes = bigIntToBytes(value);
  return sshString(bitLength(value) % 8 === 0 ? concatBytes(Uint8Array.of(0), bytes) : bytes);
}

const SSH_RSA = Uint8Array.from('ssh-rsa', (char) => char.charCodeAt(0));

/** The public key blob of the "ssh-rsa" format (RFC 4253 section 6.6): the name, e, then n. */
export function opensshPublicKeyBlob(key: Pick<RsaPrivateKey, 'n' | 'e'>): Uint8Array {
  return concatBytes(sshString(SSH_RSA), sshMpint(key.e), sshMpint(key.n));
}

/**
 * Cleans a key comment for one line of authorized_keys: control characters, line breaks included, become spaces,
 * runs of spaces become one, and the ends are trimmed.
 */
export function cleanComment(comment: string): string {
  return comment.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/ {2,}/g, ' ').trim();
}

/** The public key as one line of an OpenSSH authorized_keys file: "ssh-rsa AAAA... comment". */
export function opensshPublicKey(key: Pick<RsaPrivateKey, 'n' | 'e'>, comment: string): string {
  const line = `ssh-rsa ${bytesToBase64(opensshPublicKeyBlob(key))}`;
  const cleaned = cleanComment(comment);
  return cleaned === '' ? line : `${line} ${cleaned}`;
}

/** The SHA-256 fingerprint OpenSSH shows: "SHA256:" and the unpadded Base64 of the hash of the key blob. */
export async function opensshFingerprint(
  key: Pick<RsaPrivateKey, 'n' | 'e'>,
  digestBytes: DigestBytes,
): Promise<string> {
  const hash = await digestBytes('SHA-256', opensshPublicKeyBlob(key));
  return `SHA256:${bytesToBase64(hash, { padding: false })}`;
}

/** The line `ssh-keygen -l` prints for the key: size, fingerprint, comment ("no comment" if none) and type. */
export function fingerprintLine(bits: number, fingerprint: string, comment: string): string {
  const cleaned = cleanComment(comment);
  return `${bits} ${fingerprint} ${cleaned === '' ? 'no comment' : cleaned} (RSA)`;
}
