import { base64ToBytes, bytesToBase64 } from '@/encoding/base64';
import { utf8Decode, utf8Encode } from '@/encoding/utf8';

/*
 * HTTP Basic authentication (RFC 7617). The client joins the user-id and the password with a
 * colon, encodes the result as UTF-8 and then as Base64, and sends it after the scheme name:
 *
 *   Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==
 *
 * The server splits the decoded text at the first colon, so a user-id cannot contain one, while a
 * password can. Neither may contain control characters.
 */

/** Where a curl example sends the header. A placeholder, to be replaced with the real address. */
export const EXAMPLE_URL = 'https://example.com/';

export type EncodedCredentials = {
  /** The Base64 of `user-id:password`. */
  token: string;
  /** The value of the Authorization header: `Basic` and the token. */
  value: string;
  /** The whole header line. */
  header: string;
  /** A curl command that sends the header. */
  curl: string;
  /** Problems that make the credentials ambiguous or not allowed by RFC 7617. */
  warnings: string[];
};

/** Whether `text` has a control character, which RFC 7617 does not allow in a user-id or password. */
function hasControl(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** Builds the Authorization header for a user-id and password. Nothing is trimmed. */
export function encodeCredentials(username: string, password: string): EncodedCredentials {
  const token = bytesToBase64(utf8Encode(`${username}:${password}`));
  const value = `Basic ${token}`;
  const header = `Authorization: ${value}`;
  const warnings: string[] = [];
  if (username.includes(':')) {
    warnings.push(
      'The username contains a colon. Servers split at the first colon, so they will read part of the username as the password.',
    );
  }
  if (hasControl(username) || hasControl(password)) {
    warnings.push('RFC 7617 does not allow control characters, such as tabs or line breaks, in a username or password.');
  }
  return { token, value, header, curl: `curl -H '${header}' ${EXAMPLE_URL}`, warnings };
}

export type DecodedCredentials =
  | {
      ok: true;
      username: string;
      password: string;
      /** How the decoded bytes were read: UTF-8, or ISO-8859-1 when they are not UTF-8. */
      charset: 'UTF-8' | 'ISO-8859-1';
    }
  | { ok: false; error: string };

/** Leading space and the header name, which may come before the value. */
const HEADER_NAME = /^\s*(?:(?:proxy-)?authorization\s*:)?\s*/i;

/**
 * Reads the user-id and password from an Authorization header value such as `Basic dXNlcjpwYXNz`.
 * The header name in front is optional, the scheme name may be in any case, and the token may also
 * be pasted alone. The decoded text is split at the first colon.
 */
export function decodeHeader(input: string): DecodedCredentials {
  // Where the token starts in `input`, so that error positions count from what was pasted.
  let start = HEADER_NAME.exec(input)![0].length;
  const value = input.slice(start).trimEnd();
  if (value === '') return { ok: false, error: 'Paste a header value such as "Basic dXNlcjpwYXNz".' };

  const scheme = /^(\S+)\s+(?=\S)/.exec(value);
  if (scheme) {
    if (scheme[1].toLowerCase() !== 'basic') return { ok: false, error: `This is a ${scheme[1]} header, not Basic.` };
    start += scheme[0].length;
  } else if (value.toLowerCase() === 'basic') {
    return { ok: false, error: 'Add the Base64 credentials after Basic.' };
  }

  const decoded = base64ToBytes(input.slice(start));
  if (!decoded.ok) {
    const error = decoded.error.replace(/at position (\d+)/, (_, position) => `at position ${Number(position) + start}`);
    return { ok: false, error };
  }

  const utf8 = utf8Decode(decoded.bytes);
  // Before RFC 7617 asked for UTF-8, most clients sent ISO-8859-1, whose bytes are its code points.
  const text = utf8 ?? String.fromCharCode(...decoded.bytes);
  const colon = text.indexOf(':');
  if (colon === -1) {
    return { ok: false, error: 'The decoded text has no colon, so it holds no username and password.' };
  }
  return {
    ok: true,
    username: text.slice(0, colon),
    password: text.slice(colon + 1),
    charset: utf8 === null ? 'ISO-8859-1' : 'UTF-8',
  };
}
