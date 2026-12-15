import { bytesToBase64 } from './base64';

/** Characters of Base64 per line, as RFC 7468 requires for the strict form that OpenSSL writes. */
const LINE_LENGTH = 64;

/**
 * Wraps DER bytes in PEM text (RFC 7468): the label line, Base64 in lines of 64 characters, the closing line and a
 * final line break.
 */
export function toPem(label: string, der: Uint8Array): string {
  if (!/^[A-Z0-9]+( [A-Z0-9]+)*$/.test(label)) throw new Error(`Invalid PEM label: ${label}`);
  const base64 = bytesToBase64(der);
  const lines: string[] = [];
  for (let start = 0; start < base64.length; start += LINE_LENGTH) lines.push(base64.slice(start, start + LINE_LENGTH));
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}
