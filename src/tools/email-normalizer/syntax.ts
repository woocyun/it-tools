// A practical subset of the RFC 5322 `addr-spec` (section 3.4.1), with the
// length limits of RFC 5321 (section 4.5.3.1):
//
// - The local part is a dot-atom (atext characters, with single dots between
//   them) or a quoted string (printable ASCII and spaces, with `\` escaping
//   one printable character or space). It is ASCII only: local parts in other
//   scripts need SMTPUTF8 (RFC 6531), which this check does not cover.
// - The domain is a host name: two or more labels of letters, digits and
//   hyphens, each 1 to 63 characters, not starting or ending with a hyphen.
//   An internationalized domain is checked in its ASCII (Punycode) form.
// - Not accepted: comments in parentheses, folding white space, the obsolete
//   forms of section 4.4 and domain literals such as `[192.0.2.1]`.
// - At most 64 characters before the @, 253 in the domain and 254 in all.
//
// This says whether an address is well formed, not whether its mailbox exists.

import { domainToAscii } from '@/url/idna';

/** The characters RFC 5322 calls atext, besides letters and digits. */
const ATEXT = /^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]$/;

export type LocalPart = {
  /** The local part with any quotes and escapes removed. */
  text: string;
  quoted: boolean;
};

export type ParsedAddress =
  | {
      ok: true;
      local: LocalPart;
      /** The domain as written. */
      domain: string;
      /** The domain in lowercase ASCII, with Punycode for labels that are not ASCII. */
      asciiDomain: string;
      /** The domain in lowercase Unicode, with `xn--` labels decoded. */
      unicodeDomain: string;
      /** False when the ASCII form of an internationalized domain may differ elsewhere. */
      certain: boolean;
    }
  | { ok: false; reason: string };

function fail(reason: string): ParsedAddress {
  return { ok: false, reason };
}

function describe(char: string): string {
  if (char === ' ') return 'a space';
  if (char === '\t') return 'a tab';
  const code = char.codePointAt(0) ?? 0;
  if (code < 0x20 || code === 0x7f) return `the control character U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
  return `"${char}"`;
}

function isAscii(text: string): boolean {
  return /^[\x00-\x7f]*$/.test(text);
}

/** Checks a dot-atom local part and returns a reason when it is not one. */
function dotAtomError(local: string): string | null {
  if (local.startsWith('.')) return 'The part before the @ starts with a dot.';
  if (local.endsWith('.')) return 'The part before the @ ends with a dot.';
  if (local.includes('..')) return 'The part before the @ has two dots in a row.';
  for (const char of Array.from(local)) {
    if (char === '.' || ATEXT.test(char)) continue;
    if (char === '(' || char === ')') return 'Comments in parentheses are not supported.';
    if (!isAscii(char)) {
      return 'The part before the @ has characters that are not ASCII, which need SMTPUTF8 (RFC 6531) and are not covered.';
    }
    return `The part before the @ cannot contain ${describe(char)} unless it is in quotes.`;
  }
  return null;
}

type QuotedScan = { ok: true; text: string; end: number } | { ok: false; reason: string };

/** Reads a quoted string that starts at `input[0]`, returning its content and the index after the closing quote. */
function scanQuoted(input: string): QuotedScan {
  let text = '';
  for (let i = 1; i < input.length; i++) {
    const char = input[i];
    if (char === '"') return { ok: true, text, end: i + 1 };
    if (char === '\\') {
      const next = input[i + 1];
      if (next === undefined) break;
      if (!/^[\x20-\x7e\t]$/.test(next)) return { ok: false, reason: `A \\ in quotes cannot escape ${describe(next)}.` };
      text += next;
      i++;
      continue;
    }
    if (/^[\x20-\x7e]$/.test(char)) {
      text += char;
      continue;
    }
    if (!isAscii(char)) {
      return { ok: false, reason: 'The quoted part has characters that are not ASCII, which need SMTPUTF8 (RFC 6531) and are not covered.' };
    }
    return { ok: false, reason: `The quoted part cannot contain ${describe(char)}.` };
  }
  return { ok: false, reason: 'The quoted part has no closing quote.' };
}

function domainError(ascii: string): string | null {
  if (ascii.startsWith('.')) return 'The domain starts with a dot.';
  if (ascii.endsWith('.')) return 'The domain ends with a dot.';
  const labels = ascii.split('.');
  if (labels.some((label) => label === '')) return 'The domain has two dots in a row.';
  if (labels.length < 2) return 'The domain needs at least one dot, as in example.com.';
  for (const label of labels) {
    if (label.length > 63) return `The domain label "${label.slice(0, 12)}..." is longer than 63 characters.`;
    const bad = Array.from(label).find((char) => !/^[a-z0-9-]$/.test(char));
    if (bad !== undefined) return `The domain cannot contain ${describe(bad)}.`;
    if (label.startsWith('-') || label.endsWith('-')) return `The domain label "${label}" starts or ends with a hyphen.`;
  }
  if (/^[0-9]+$/.test(labels[labels.length - 1])) return 'The domain ends in a number, as an IP address does. Only host names are supported.';
  if (ascii.length > 253) return 'The domain is longer than 253 characters.';
  return null;
}

/** Checks an address such as `someone@example.com`, already trimmed, against the subset described above. */
export function parseAddress(address: string): ParsedAddress {
  if (address === '') return fail('The address is empty.');

  let local: LocalPart;
  let rest: string;
  if (address.startsWith('"')) {
    const quoted = scanQuoted(address);
    if (!quoted.ok) return fail(quoted.reason);
    rest = address.slice(quoted.end);
    if (!rest.startsWith('@')) {
      return fail(rest === '' ? 'There is no @.' : 'The closing quote must be followed by the @.');
    }
    local = { text: quoted.text, quoted: true };
  } else {
    const at = address.indexOf('@');
    if (at === -1) return fail('There is no @.');
    const text = address.slice(0, at);
    if (text === '') return fail('There is nothing before the @.');
    if (text.includes('"')) return fail('A quoted part before the @ must cover all of it.');
    const error = dotAtomError(text);
    if (error) return fail(error);
    local = { text, quoted: false };
    rest = address.slice(at);
  }

  const domain = rest.slice(1);
  if (domain === '') return fail('There is nothing after the @.');
  if (domain.includes('@')) return fail('There is more than one @ outside quotes.');
  if (domain.startsWith('[')) return fail('Domain literals such as [192.0.2.1] are not supported.');
  if (domain.includes('(') || domain.includes(')')) return fail('Comments in parentheses are not supported.');
  const ws = Array.from(domain).find((char) => /\s/.test(char));
  if (ws !== undefined) return fail(`The domain cannot contain ${describe(ws)}.`);

  const written = address.length - domain.length - 1;
  if (written > 64) return fail('The part before the @ is longer than 64 characters.');

  const converted = domainToAscii(domain);
  if (!converted.ok) return fail(converted.error.replace(/host name/g, 'domain').replace(/\bhost\b/g, 'domain'));
  const error = domainError(converted.ascii);
  if (error) return fail(error);
  if (written + 1 + converted.ascii.length > 254) return fail('The address is longer than 254 characters.');

  return {
    ok: true,
    local,
    domain,
    asciiDomain: converted.ascii,
    unicodeDomain: converted.unicode,
    certain: converted.certain,
  };
}

/** Whether `text` can be written as a dot-atom, with no quotes. */
export function isDotAtom(text: string): boolean {
  return text !== '' && dotAtomError(text) === null;
}

/** Writes a local part, quoting and escaping it only when it is not a dot-atom. */
export function formatLocal(text: string): string {
  if (isDotAtom(text)) return text;
  return `"${text.replace(/["\\]/g, (char) => `\\${char}`)}"`;
}
