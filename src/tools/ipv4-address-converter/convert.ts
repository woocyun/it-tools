import { formatIpv4, IPV4_ADDRESSES, ipv4Octets } from '@/network/ipv4';

const MAX_IPV4 = IPV4_ADDRESSES - 1;

/** The ways of writing an IPv4 address that the converter reads and writes. */
export type AddressForm = 'dotted-decimal' | 'decimal' | 'hex' | 'dotted-hex' | 'binary' | 'ipv4-mapped';

export const FORM_NAMES: Record<AddressForm, string> = {
  'dotted-decimal': 'dotted decimal',
  decimal: 'a decimal number',
  hex: 'a hexadecimal number',
  'dotted-hex': 'dotted hex',
  binary: 'binary',
  'ipv4-mapped': 'an IPv4-mapped IPv6 address',
};

/**
 * What the converter made of the text typed so far.
 *
 * `incomplete` means the text could still become an address in the form named, such as `192.0.2`,
 * and is not worth an error message yet.
 */
export type ReadResult =
  | { state: 'empty' }
  | { state: 'incomplete'; form: AddressForm }
  | { state: 'error'; form: AddressForm | null; error: string }
  | { state: 'ok'; form: AddressForm; value: number };

const TOO_LARGE = 'That is over 4294967295 (0xFFFFFFFF), the largest IPv4 address.';
const OCTAL = 'some systems read a number with a leading zero as octal.';
const UNKNOWN = 'That is not an IPv4 address in any form this tool reads.';

type Step = { state: 'incomplete' } | { state: 'error'; error: string } | { state: 'ok'; value: number };

function withForm(form: AddressForm, result: Step): ReadResult {
  return result.state === 'ok'
    ? { state: 'ok', form, value: result.value }
    : result.state === 'error'
      ? { state: 'error', form, error: result.error }
      : { state: 'incomplete', form };
}

/**
 * Splits dotted text into its parts and applies `readPart` to each. A trailing empty part, as in
 * `192.0.`, makes the address incomplete; so do fewer than four parts.
 */
function readDotted(text: string, readPart: (part: string, last: boolean) => Step): Step {
  const parts = text.split('.');
  if (parts.length > 4) return { state: 'error', error: 'An IPv4 address has four parts, separated by dots.' };
  let value = 0;
  let incomplete = parts.length < 4;
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    if (parts[i] === '') {
      if (last) {
        incomplete = true;
        continue;
      }
      return { state: 'error', error: 'A part is missing between two dots.' };
    }
    const part = readPart(parts[i], last);
    if (part.state === 'error') return part;
    if (part.state === 'incomplete') incomplete = true;
    else value = value * 256 + part.value;
  }
  return incomplete ? { state: 'incomplete' } : { state: 'ok', value };
}

function readDecimalOctet(part: string): Step {
  if (!/^\d+$/.test(part)) return { state: 'error', error: `“${part}” is not a number from 0 to 255.` };
  if (part.length > 1 && part.startsWith('0')) {
    return { state: 'error', error: `“${part}” has a leading zero: ${OCTAL} Remove it.` };
  }
  if (Number(part) > 255) return { state: 'error', error: `${part} is over 255, the largest octet.` };
  return { state: 'ok', value: Number(part) };
}

function readHexOctet(part: string, last: boolean): Step {
  const match = /^(0x)?([0-9a-f]*)$/i.exec(part);
  if (!match) return { state: 'error', error: `“${part}” is not a hexadecimal octet.` };
  const digits = match[2];
  if (digits === '') {
    return last ? { state: 'incomplete' } : { state: 'error', error: `“${part}” has no hex digits.` };
  }
  if (digits.length > 2) return { state: 'error', error: `“${part}” has more than two hex digits.` };
  return { state: 'ok', value: parseInt(digits, 16) };
}

function readBinaryOctet(part: string, last: boolean): Step {
  if (!/^[01]+$/.test(part)) return { state: 'error', error: 'Binary digits are 0 and 1.' };
  if (part.length > 8 || (part.length < 8 && !last)) {
    return { state: 'error', error: 'Write each binary octet as 8 bits.' };
  }
  return part.length < 8 ? { state: 'incomplete' } : { state: 'ok', value: parseInt(part, 2) };
}

/** Reads digits in base 2 or 16 as a whole number, ignoring leading zeros. */
function readDigits(digits: string, base: 2 | 16): Step {
  const significant = digits.replace(/^0+/, '');
  if (significant.length > (base === 2 ? 32 : 8)) return { state: 'error', error: TOO_LARGE };
  return { state: 'ok', value: significant === '' ? 0 : parseInt(significant, base) };
}

/** Reads the eight 16-bit groups of an IPv6 address, or returns `null`. Accepts `::` and a dotted IPv4 ending. */
export function parseIpv6(text: string): number[] | null {
  const halves = text.split('::');
  if (halves.length > 2) return null;

  const groupsOf = (half: string, holdsEnd: boolean): number[] | null => {
    if (half === '') return [];
    const parts = half.split(':');
    const groups: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.includes('.')) {
        if (!holdsEnd || i !== parts.length - 1) return null;
        const ipv4 = readDotted(part, readDecimalOctet);
        if (ipv4.state !== 'ok') return null;
        groups.push(Math.floor(ipv4.value / 65536), ipv4.value % 65536);
      } else if (/^[0-9a-f]{1,4}$/i.test(part)) {
        groups.push(parseInt(part, 16));
      } else {
        return null;
      }
    }
    return groups;
  };

  const left = groupsOf(halves[0], halves.length === 1);
  if (left === null) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const right = groupsOf(halves[1], true);
  if (right === null) return null;
  // `::` stands for one or more groups of zeros.
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right];
}

/** The IPv4 address inside an IPv4-mapped IPv6 address (`::ffff:0:0/96`), or `null`. */
export function parseIpv4Mapped(text: string): number | null {
  const groups = parseIpv6(text);
  if (groups === null) return null;
  if (groups.slice(0, 5).some((group) => group !== 0) || groups[5] !== 0xffff) return null;
  return groups[6] * 65536 + groups[7];
}

// Endings that turn any unfinished IPv4-mapped address into a finished one, tried in every combination.
const GROUP_ENDINGS = ['', '0', 'f', 'ff', 'fff', 'ffff'];
const JOINS = ['', ':', '::'];
const TAILS = ['', '0', '0:0', 'ffff:0:0', '0:ffff:0:0'];

/** Whether more typing could turn the text into an IPv4-mapped IPv6 address. */
function couldBecomeMapped(text: string): boolean {
  return GROUP_ENDINGS.some((ending) =>
    JOINS.some((join) => TAILS.some((tail) => parseIpv4Mapped(text + ending + join + tail) !== null)),
  );
}

function readMapped(text: string): Step {
  const notMapped = {
    state: 'error',
    error: 'Only an IPv4-mapped IPv6 address, such as ::ffff:192.0.2.1, holds an IPv4 address.',
  } as const;
  if (!/^[0-9a-f:.]+$/i.test(text)) return notMapped;

  const lastColon = text.lastIndexOf(':');
  const ending = text.slice(lastColon + 1);
  if (ending.includes('.')) {
    const ipv4 = readDotted(ending, readDecimalOctet);
    if (ipv4.state === 'error') return ipv4;
    if (parseIpv4Mapped(text.slice(0, lastColon + 1) + '0.0.0.0') === null) return notMapped;
    return ipv4;
  }

  const value = parseIpv4Mapped(text);
  if (value !== null) return { state: 'ok', value };
  return couldBecomeMapped(text) ? { state: 'incomplete' } : notMapped;
}

function readBits(bits: string): Step {
  if (!/^[01]*$/.test(bits)) return { state: 'error', error: 'Binary digits are 0 and 1.' };
  if (bits.length > 32) return { state: 'error', error: 'That is more than 32 bits.' };
  return bits.length < 32 ? { state: 'incomplete' } : { state: 'ok', value: parseInt(bits, 2) };
}

/**
 * Reads an IPv4 address written in any of the forms in {@link AddressForm}, and says which form it
 * was:
 *
 * - dotted decimal: `192.0.2.1`; octets with a leading zero are refused, as some systems read them as octal
 * - a decimal number: `3221225985`
 * - a hexadecimal number with `0x`: `0xC0000201`
 * - dotted hex: `c0.00.02.01`, or `0xc0.0x00.0x02.0x01`; needs a letter or `0x` somewhere, or it is dotted decimal
 * - binary: 32 bits, optionally grouped with spaces or underscores, or four dotted groups of 8 bits;
 *   or `0b` and up to 32 bits
 * - an IPv4-mapped IPv6 address: `::ffff:192.0.2.1` or `::ffff:c000:201`, in any IPv6 notation
 */
export function readAddress(input: string): ReadResult {
  const text = input.trim();
  if (text === '') return { state: 'empty' };

  if (text.includes(':')) return withForm('ipv4-mapped', readMapped(text));

  if (/^0x/i.test(text) && !text.includes('.')) {
    const digits = text.slice(2);
    if (digits === '') return { state: 'incomplete', form: 'hex' };
    if (!/^[0-9a-f]+$/i.test(digits)) {
      return { state: 'error', form: 'hex', error: 'Hexadecimal digits are 0 to 9 and a to f.' };
    }
    return withForm('hex', readDigits(digits, 16));
  }

  if (/^0b/i.test(text)) {
    const digits = text.slice(2).replace(/[\s_]/g, '');
    if (digits === '') return { state: 'incomplete', form: 'binary' };
    if (!/^[01]+$/.test(digits)) return { state: 'error', form: 'binary', error: 'Binary digits are 0 and 1.' };
    return withForm('binary', readDigits(digits, 2));
  }

  if (text.includes('.')) {
    const parts = text.split('.');
    if (parts.every((part) => /^[01]*$/.test(part)) && parts.some((part) => part.length > 3)) {
      return withForm('binary', readDotted(text, readBinaryOctet));
    }
    if (parts.every((part) => /^\d*$/.test(part))) {
      return withForm('dotted-decimal', readDotted(text, readDecimalOctet));
    }
    if (parts.every((part) => /^(0x)?[0-9a-f]*$/i.test(part))) {
      return withForm('dotted-hex', readDotted(text, readHexOctet));
    }
    return { state: 'error', form: null, error: UNKNOWN };
  }

  if (/[\s_]/.test(text)) {
    return /^[01\s_]+$/.test(text)
      ? withForm('binary', readBits(text.replace(/[\s_]/g, '')))
      : { state: 'error', form: null, error: UNKNOWN };
  }

  if (/^\d+$/.test(text)) {
    // No decimal address has more than 10 digits, so a longer run of ones and zeros is binary.
    if (text.length > 10 && /^[01]+$/.test(text)) return withForm('binary', readBits(text));
    if (text.length > 1 && text.startsWith('0')) {
      return { state: 'error', form: 'decimal', error: `A leading zero is not allowed: ${OCTAL}` };
    }
    if (text.length > 10 || Number(text) > MAX_IPV4) return { state: 'error', form: 'decimal', error: TOO_LARGE };
    return { state: 'ok', form: 'decimal', value: Number(text) };
  }

  if (/^[0-9a-f]+$/i.test(text)) {
    // One or two hex digits may be the first octet of dotted hex.
    if (text.length <= 2) return { state: 'incomplete', form: 'dotted-hex' };
    return { state: 'error', form: 'hex', error: 'Start a hexadecimal number with 0x.' };
  }

  return { state: 'error', form: null, error: UNKNOWN };
}

export type FormattedAddress = { key: AddressForm | 'ipv4-mapped-hex'; label: string; value: string };

/** An address written in every form the converter knows. */
export function formatAddress(value: number): FormattedAddress[] {
  const octets = ipv4Octets(value);
  const high = Math.floor(value / 65536);
  const low = value % 65536;
  return [
    { key: 'dotted-decimal', label: 'Dotted decimal', value: formatIpv4(value) },
    { key: 'decimal', label: 'Decimal', value: String(value) },
    { key: 'hex', label: 'Hexadecimal', value: `0x${value.toString(16).toUpperCase().padStart(8, '0')}` },
    {
      key: 'dotted-hex',
      label: 'Dotted hex',
      value: octets.map((octet) => octet.toString(16).padStart(2, '0')).join('.'),
    },
    {
      key: 'binary',
      label: 'Binary',
      value: octets.map((octet) => octet.toString(2).padStart(8, '0')).join('.'),
    },
    { key: 'ipv4-mapped', label: 'IPv4-mapped IPv6', value: `::ffff:${formatIpv4(value)}` },
    {
      key: 'ipv4-mapped-hex',
      label: 'IPv4-mapped IPv6, hex',
      value: `::ffff:${high.toString(16)}:${low.toString(16)}`,
    },
  ];
}
