/**
 * A reader for DER and BER (ITU-T X.690), enough to take apart certificates and CMS messages. It reads one element
 * at a time and keeps offsets into the original bytes, so a caller can hash or re-check the exact bytes of an element
 * (as signatures need). BER's indefinite lengths are accepted, since some PDF signers write them.
 */

import { bytesToBigInt } from '@/crypto/bigint';
import { utf8DecodeLenient } from '@/encoding/utf8';

export const TAG = {
  BOOLEAN: 0x01,
  INTEGER: 0x02,
  BIT_STRING: 0x03,
  OCTET_STRING: 0x04,
  NULL: 0x05,
  OBJECT_IDENTIFIER: 0x06,
  UTF8_STRING: 0x0c,
  SEQUENCE: 0x10,
  SET: 0x11,
  PRINTABLE_STRING: 0x13,
  T61_STRING: 0x14,
  IA5_STRING: 0x16,
  UTC_TIME: 0x17,
  GENERALIZED_TIME: 0x18,
  VISIBLE_STRING: 0x1a,
  UNIVERSAL_STRING: 0x1c,
  BMP_STRING: 0x1e,
} as const;

export type TagClass = 'universal' | 'application' | 'context' | 'private';

const CLASSES: readonly TagClass[] = ['universal', 'application', 'context', 'private'];

/** Thrown for bytes that are not a well-formed encoding, or not the structure a reader expected. */
export class DerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DerError';
  }
}

export type DerElement = {
  tagClass: TagClass;
  constructed: boolean;
  /** The tag number within its class, such as 0x10 for a universal SEQUENCE or 0 for [0]. */
  tag: number;
  /** The bytes the element was read from; the offsets below index into them. */
  source: Uint8Array;
  /** Where the identifier octet is. */
  start: number;
  /** Where the content starts. */
  contentStart: number;
  /** Where the content ends (for an indefinite length, before the end-of-contents octets). */
  contentEnd: number;
  /** Where the element ends, after any end-of-contents octets. */
  end: number;
};

/** Reads the element that starts at `offset`. */
export function readElement(source: Uint8Array, offset = 0, limit = source.length, depth = 0): DerElement {
  if (depth > 64) throw new DerError('Nested too deeply');
  let at = offset;
  if (at >= limit) throw new DerError('Unexpected end of data');
  const first = source[at++];
  const tagClass = CLASSES[first >> 6];
  const constructed = (first & 0x20) !== 0;
  let tag = first & 0x1f;
  if (tag === 0x1f) {
    tag = 0;
    for (;;) {
      if (at >= limit) throw new DerError('Unexpected end of data in a tag');
      const byte = source[at++];
      tag = tag * 128 + (byte & 0x7f);
      if (tag > 0x1fffff) throw new DerError('Tag number too large');
      if ((byte & 0x80) === 0) break;
    }
  }
  if (at >= limit) throw new DerError('Unexpected end of data in a length');
  const lengthByte = source[at++];
  if (lengthByte === 0x80) {
    if (!constructed) throw new DerError('Indefinite length on a primitive element');
    const contentStart = at;
    // Children follow until two zero octets.
    for (;;) {
      if (at + 1 >= limit) throw new DerError('Missing end of contents');
      if (source[at] === 0 && source[at + 1] === 0) {
        return { tagClass, constructed, tag, source, start: offset, contentStart, contentEnd: at, end: at + 2 };
      }
      at = readElement(source, at, limit, depth + 1).end;
    }
  }
  let length = lengthByte;
  if (lengthByte > 0x80) {
    const count = lengthByte & 0x7f;
    if (count > 4) throw new DerError('Length too large');
    length = 0;
    for (let index = 0; index < count; index++) {
      if (at >= limit) throw new DerError('Unexpected end of data in a length');
      length = length * 256 + source[at++];
    }
  } else if (lengthByte === 0xff) {
    throw new DerError('Invalid length');
  }
  if (at + length > limit) throw new DerError('Element runs past the end of the data');
  return { tagClass, constructed, tag, source, start: offset, contentStart: at, contentEnd: at + length, end: at + length };
}

/** The whole element, identifier and length included. */
export function elementBytes(element: DerElement): Uint8Array {
  return element.source.subarray(element.start, element.end);
}

/** The content octets of a primitive element. */
export function contentBytes(element: DerElement): Uint8Array {
  return element.source.subarray(element.contentStart, element.contentEnd);
}

/** The elements inside a constructed element. */
export function children(element: DerElement): DerElement[] {
  if (!element.constructed) throw new DerError('Expected a constructed element');
  const result: DerElement[] = [];
  for (let at = element.contentStart; at < element.contentEnd; ) {
    const child = readElement(element.source, at, element.contentEnd);
    result.push(child);
    at = child.end;
  }
  return result;
}

export function isUniversal(element: DerElement, tag: number): boolean {
  return element.tagClass === 'universal' && element.tag === tag;
}

export function isContext(element: DerElement, tag: number): boolean {
  return element.tagClass === 'context' && element.tag === tag;
}

/** Checks that `element` is the universal type `tag`, naming `what` in the error otherwise. */
export function expectUniversal(element: DerElement | undefined, tag: number, what: string): DerElement {
  if (!element || !isUniversal(element, tag)) throw new DerError(`Expected ${what}`);
  return element;
}

export function sequenceOf(element: DerElement | undefined, what: string): DerElement[] {
  return children(expectUniversal(element, TAG.SEQUENCE, what));
}

/** An INTEGER as a bigint (negative values in two's complement are supported). */
export function readInteger(element: DerElement | undefined, what = 'an integer'): bigint {
  const bytes = contentBytes(expectUniversal(element, TAG.INTEGER, what));
  if (bytes.length === 0) throw new DerError(`Empty ${what}`);
  const value = bytesToBigInt(bytes);
  return bytes[0] & 0x80 ? value - (1n << BigInt(bytes.length * 8)) : value;
}

/** An OBJECT IDENTIFIER in dotted form. */
export function readObjectIdentifier(element: DerElement | undefined, what = 'an object identifier'): string {
  const bytes = contentBytes(expectUniversal(element, TAG.OBJECT_IDENTIFIER, what));
  if (bytes.length === 0 || (bytes[bytes.length - 1] & 0x80) !== 0) throw new DerError(`Malformed ${what}`);
  const arcs: number[] = [];
  let value = 0;
  for (const byte of bytes) {
    value = value * 128 + (byte & 0x7f);
    if (!Number.isSafeInteger(value)) throw new DerError(`Malformed ${what}`);
    if ((byte & 0x80) === 0) {
      if (arcs.length === 0) {
        const top = value < 40 ? 0 : value < 80 ? 1 : 2;
        arcs.push(top, value - top * 40);
      } else {
        arcs.push(value);
      }
      value = 0;
    }
  }
  return arcs.join('.');
}

/** The bytes of an OCTET STRING, joining the pieces of a constructed (BER) one. */
export function readOctetString(element: DerElement | undefined, what = 'an octet string'): Uint8Array {
  const checked = expectUniversal(element, TAG.OCTET_STRING, what);
  if (!checked.constructed) return contentBytes(checked);
  const parts = children(checked).map((child) => readOctetString(child, what));
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const joined = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}

/** The bytes of a BIT STRING of whole bytes. */
export function readBitString(element: DerElement | undefined, what = 'a bit string'): Uint8Array {
  const bytes = contentBytes(expectUniversal(element, TAG.BIT_STRING, what));
  if (bytes.length === 0 || bytes[0] !== 0) throw new DerError(`Expected ${what} of whole bytes`);
  return bytes.subarray(1);
}

function latin1(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return text;
}

/** A string of any of the ASN.1 string types used in names and attributes, or null for another type. */
export function readString(element: DerElement): string | null {
  if (element.tagClass !== 'universal' || element.constructed) return null;
  const bytes = contentBytes(element);
  switch (element.tag) {
    case TAG.UTF8_STRING:
      return utf8DecodeLenient(bytes);
    case TAG.PRINTABLE_STRING:
    case TAG.IA5_STRING:
    case TAG.VISIBLE_STRING:
    case TAG.T61_STRING:
      return latin1(bytes);
    case TAG.BMP_STRING: {
      let text = '';
      for (let index = 0; index + 1 < bytes.length; index += 2) {
        text += String.fromCharCode((bytes[index] << 8) | bytes[index + 1]);
      }
      return text;
    }
    case TAG.UNIVERSAL_STRING: {
      let text = '';
      for (let index = 0; index + 3 < bytes.length; index += 4) {
        const code = ((bytes[index] << 24) | (bytes[index + 1] << 16) | (bytes[index + 2] << 8) | bytes[index + 3]) >>> 0;
        text += code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd';
      }
      return text;
    }
    default:
      return null;
  }
}

/** A UTCTime or GeneralizedTime as a Date (UTC; fractional seconds kept to the millisecond). */
export function readTime(element: DerElement | undefined, what = 'a time'): Date {
  if (!element || element.tagClass !== 'universal') throw new DerError(`Expected ${what}`);
  const text = latin1(contentBytes(element));
  let match: RegExpExecArray | null;
  let year: number;
  if (element.tag === TAG.UTC_TIME) {
    match = /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?(Z|[+-]\d{4})$/.exec(text);
    if (!match) throw new DerError(`Malformed ${what}`);
    const short = Number(match[1]);
    // RFC 5280: two-digit years from 50 are 19xx, below 50 are 20xx.
    year = short >= 50 ? 1900 + short : 2000 + short;
    return utcDate(year, match[2], match[3], match[4], match[5], match[6] ?? '0', '', match[7]);
  }
  if (element.tag === TAG.GENERALIZED_TIME) {
    match = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?(?:[.,](\d+))?(Z|[+-]\d{4})?$/.exec(text);
    if (!match) throw new DerError(`Malformed ${what}`);
    return utcDate(Number(match[1]), match[2], match[3], match[4], match[5], match[6] ?? '0', match[7] ?? '', match[8] ?? 'Z');
  }
  throw new DerError(`Expected ${what}`);
}

function utcDate(
  year: number,
  month: string,
  day: string,
  hour: string,
  minute: string,
  second: string,
  fraction: string,
  zone: string,
): Date {
  const milliseconds = fraction ? Math.round(Number(`0.${fraction}`) * 1000) : 0;
  let time = Date.UTC(year, Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second), milliseconds);
  if (zone !== 'Z') {
    const sign = zone[0] === '-' ? -1 : 1;
    time -= sign * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3, 5))) * 60_000;
  }
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) throw new DerError('Malformed time');
  return date;
}
