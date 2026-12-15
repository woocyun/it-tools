// The host parser of the WHATWG URL Standard: domains, IPv4 and IPv6
// addresses, and the opaque hosts of schemes such as `ssh` or `foo`.

import { percentDecodeLenient } from '@/encoding/percent';

import { domainToAscii } from './idna';
import { percentEncodeSet, C0_CONTROL_SET } from './percent-sets';

export type Host =
  | {
      type: 'domain';
      /** As it appears in the URL: lowercase, with each non-ASCII label in Punycode. */
      ascii: string;
      /** Whether `ascii` is certain. See `domainToAscii`. */
      certain: boolean;
      /** With each Punycode label decoded. */
      unicode: string;
    }
  | { type: 'ipv4'; address: number }
  | { type: 'ipv6'; pieces: readonly number[] }
  | { type: 'opaque'; value: string }
  | { type: 'empty' };

export type HostResult = { ok: true; host: Host } | { ok: false; error: string };

const FORBIDDEN_HOST = /[\u0000\u0009\u000a\u000d #/:<>?@[\\\]^|]/;
const FORBIDDEN_DOMAIN = /[\u0000- #%/:<>?@[\\\]^|\u007f]/;

function describe(char: string): string {
  if (char === ' ') return 'a space';
  const code = char.charCodeAt(0);
  if (code < 0x20 || code === 0x7f) return `the control character U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
  return `"${char}"`;
}

function fail(error: string): HostResult {
  return { ok: false, error };
}

/**
 * Parses an IPv4 number: decimal, octal with a leading 0, or hexadecimal
 * with 0x. Returns `null` if it is not one.
 */
function parseIpv4Number(text: string): number | null {
  if (text === '') return null;
  let radix = 10;
  let digits = text;
  if (/^0x/i.test(digits)) {
    radix = 16;
    digits = digits.slice(2);
  } else if (digits.length > 1 && digits.startsWith('0')) {
    radix = 8;
    digits = digits.slice(1);
  }
  if (digits === '') return 0;
  const pattern = radix === 16 ? /^[0-9a-f]+$/i : radix === 8 ? /^[0-7]+$/ : /^[0-9]+$/;
  if (!pattern.test(digits)) return null;
  let value = 0;
  for (const digit of digits) {
    // Past 2^32 the exact value no longer matters, only that it is too large.
    value = Math.min(value * radix + parseInt(digit, radix), 2 ** 40);
  }
  return value;
}

/** Whether the last label of a domain is a number, which makes the domain an IPv4 address. */
function endsInNumber(domain: string): boolean {
  const parts = domain.split('.');
  if (parts[parts.length - 1] === '') {
    if (parts.length === 1) return false;
    parts.pop();
  }
  const last = parts[parts.length - 1];
  if (/^[0-9]+$/.test(last)) return true;
  return parseIpv4Number(last) !== null;
}

function parseIpv4(domain: string): HostResult {
  const parts = domain.split('.');
  if (parts[parts.length - 1] === '' && parts.length > 1) parts.pop();
  if (parts.length > 4) return fail(`${domain} is not an IPv4 address: it has more than four parts.`);
  const numbers: number[] = [];
  for (const part of parts) {
    const number = parseIpv4Number(part);
    if (number === null) return fail(`${domain} is not an IPv4 address: "${part}" is not a number.`);
    numbers.push(number);
  }
  for (let index = 0; index < numbers.length - 1; index++) {
    if (numbers[index] > 255) return fail(`${domain} is not an IPv4 address: ${parts[index]} is over 255.`);
  }
  const last = numbers[numbers.length - 1];
  if (last >= 256 ** (5 - numbers.length)) {
    const reason = numbers.length === 4 ? 'is over 255' : 'is too large for the last part';
    return fail(`${domain} is not an IPv4 address: ${parts[parts.length - 1]} ${reason}.`);
  }
  let address = last;
  for (let index = 0; index < numbers.length - 1; index++) {
    address += numbers[index] * 256 ** (3 - index);
  }
  return { ok: true, host: { type: 'ipv4', address } };
}

function parseIpv6(input: string): HostResult {
  const invalid = (reason: string) => fail(`[${input}] is not an IPv6 address: ${reason}`);
  const chars = Array.from(input);
  const pieces = [0, 0, 0, 0, 0, 0, 0, 0];
  let pieceIndex = 0;
  let compress: number | null = null;
  let pointer = 0;
  const at = (offset = 0) => chars[pointer + offset];
  const isHex = (char: string | undefined) => char !== undefined && /^[0-9a-f]$/i.test(char);
  const isDigit = (char: string | undefined) => char !== undefined && /^[0-9]$/.test(char);

  if (at() === ':') {
    if (at(1) !== ':') return invalid('it starts with a single colon.');
    pointer += 2;
    pieceIndex += 1;
    compress = pieceIndex;
  }
  while (at() !== undefined) {
    if (pieceIndex === 8) return invalid('it has more than eight groups.');
    if (at() === ':') {
      if (compress !== null) return invalid('it has :: more than once.');
      pointer += 1;
      pieceIndex += 1;
      compress = pieceIndex;
      continue;
    }
    let value = 0;
    let length = 0;
    while (length < 4 && isHex(at())) {
      value = value * 0x10 + parseInt(at(), 16);
      pointer += 1;
      length += 1;
    }
    if (at() === '.') {
      // An IPv4 address in the last two groups, such as ::ffff:192.0.2.1.
      if (length === 0) return invalid('a dot is not preceded by a number.');
      pointer -= length;
      if (pieceIndex > 6) return invalid('an IPv4 address there needs the last two groups.');
      let numbersSeen = 0;
      while (at() !== undefined) {
        let part: number | null = null;
        if (numbersSeen > 0) {
          if (at() === '.' && numbersSeen < 4) pointer += 1;
          else return invalid('its IPv4 part is not four numbers separated by dots.');
        }
        if (!isDigit(at())) return invalid('its IPv4 part is not four numbers separated by dots.');
        while (isDigit(at())) {
          const digit = parseInt(at(), 10);
          if (part === null) part = digit;
          else if (part === 0) return invalid('a number in its IPv4 part starts with 0.');
          else part = part * 10 + digit;
          if (part > 255) return invalid('a number in its IPv4 part is over 255.');
          pointer += 1;
        }
        pieces[pieceIndex] = pieces[pieceIndex] * 0x100 + part!;
        numbersSeen += 1;
        if (numbersSeen === 2 || numbersSeen === 4) pieceIndex += 1;
      }
      if (numbersSeen !== 4) return invalid('its IPv4 part is not four numbers separated by dots.');
      break;
    } else if (at() === ':') {
      pointer += 1;
      if (at() === undefined) return invalid('it ends with a single colon.');
    } else if (at() !== undefined) {
      return invalid(
        isHex(chars[pointer - 1]) && length === 4 && isHex(at())
          ? 'a group has more than four hex digits.'
          : `${describe(at())} is not a hex digit.`,
      );
    }
    pieces[pieceIndex] = value;
    pieceIndex += 1;
  }
  if (compress !== null) {
    let swaps = pieceIndex - compress;
    pieceIndex = 7;
    while (pieceIndex !== 0 && swaps > 0) {
      const other = compress + swaps - 1;
      [pieces[pieceIndex], pieces[other]] = [pieces[other], pieces[pieceIndex]];
      pieceIndex -= 1;
      swaps -= 1;
    }
  } else if (pieceIndex !== 8) {
    return invalid('it has fewer than eight groups and no ::.');
  }
  return { ok: true, host: { type: 'ipv6', pieces } };
}

/**
 * Parses the host of a URL. `opaque` is set for schemes the URL Standard
 * does not know, whose hosts are kept as they are apart from escaping.
 */
export function parseHost(input: string, opaque: boolean): HostResult {
  if (input.startsWith('[')) {
    if (!input.endsWith(']')) {
      return fail(input.includes(']') ? 'Only a port can follow the ] of an IPv6 address.' : 'The IPv6 address has no closing ].');
    }
    return parseIpv6(input.slice(1, -1));
  }
  if (opaque) {
    if (input === '') return { ok: true, host: { type: 'empty' } };
    const forbidden = FORBIDDEN_HOST.exec(input);
    if (forbidden) return fail(`A host cannot contain ${describe(forbidden[0])}.`);
    return { ok: true, host: { type: 'opaque', value: percentEncodeSet(input, C0_CONTROL_SET) } };
  }

  const domain = percentDecodeLenient(input);
  const result = domainToAscii(domain);
  if (!result.ok) return result;
  const forbidden = FORBIDDEN_DOMAIN.exec(result.ascii);
  if (forbidden) {
    // Name the character as typed: a % here is one that did not start an escape.
    return fail(`A host name cannot contain ${describe(forbidden[0])}.`);
  }
  if (endsInNumber(result.ascii)) return parseIpv4(result.ascii);
  return { ok: true, host: { type: 'domain', ascii: result.ascii, certain: result.certain, unicode: result.unicode } };
}

function serializeIpv6(pieces: readonly number[]): string {
  // The first longest run of two or more zero groups is written as ::.
  let bestStart = -1;
  let bestLength = 1;
  for (let start = 0; start < 8; ) {
    let end = start;
    while (end < 8 && pieces[end] === 0) end += 1;
    if (end - start > bestLength) {
      bestStart = start;
      bestLength = end - start;
    }
    start = end === start ? start + 1 : end;
  }
  let output = '';
  for (let index = 0; index < 8; index++) {
    if (index === bestStart) {
      output += index === 0 ? '::' : ':';
      index += bestLength - 1;
      continue;
    }
    output += pieces[index].toString(16);
    if (index !== 7) output += ':';
  }
  return output;
}

/** The host as written in a URL. `unicode` writes a domain with its Punycode labels decoded. */
export function serializeHost(host: Host, unicode = false): string {
  switch (host.type) {
    case 'domain':
      return unicode ? host.unicode : host.ascii;
    case 'ipv4':
      return [24, 16, 8, 0].map((shift) => Math.floor(host.address / 2 ** shift) % 256).join('.');
    case 'ipv6':
      return `[${serializeIpv6(host.pieces)}]`;
    case 'opaque':
      return host.value;
    case 'empty':
      return '';
  }
}
