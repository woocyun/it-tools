/**
 * A minimal DER (ITU-T X.690) encoder: only the types needed to write RSA keys. Each function returns the complete
 * encoding of one value, tag and length included, so they nest by passing the results to `derSequence`.
 */

import { bigIntToBytes, bitLength } from '@/crypto/bigint';

const TAG_INTEGER = 0x02;
const TAG_BIT_STRING = 0x03;
const TAG_OCTET_STRING = 0x04;
const TAG_NULL = 0x05;
const TAG_OBJECT_IDENTIFIER = 0x06;
const TAG_SEQUENCE = 0x30;

/** Joins byte arrays end to end. */
export function concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

/** The DER length octets: short form below 128, otherwise 0x80 plus the count of length bytes, then the length. */
export function derLength(length: number): Uint8Array {
  if (!Number.isInteger(length) || length < 0) throw new Error(`Invalid length: ${length}`);
  if (length < 0x80) return Uint8Array.of(length);
  const bytes: number[] = [];
  for (let rest = length; rest > 0; rest = Math.floor(rest / 256)) bytes.unshift(rest % 256);
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

function tagged(tag: number, content: Uint8Array): Uint8Array {
  return concatBytes(Uint8Array.of(tag), derLength(content.length), content);
}

/**
 * An INTEGER holding a non-negative number. DER writes two's complement in the fewest bytes, so a zero byte goes in
 * front when the top bit would otherwise read as a minus sign.
 */
export function derInteger(value: bigint): Uint8Array {
  if (value < 0n) throw new Error('Only non-negative integers are supported');
  const bytes = bigIntToBytes(value);
  const content = value > 0n && bitLength(value) % 8 === 0 ? concatBytes(Uint8Array.of(0), bytes) : bytes;
  return tagged(TAG_INTEGER, content);
}

/** A BIT STRING of whole bytes (no unused bits in the last byte). */
export function derBitString(bytes: Uint8Array): Uint8Array {
  return tagged(TAG_BIT_STRING, concatBytes(Uint8Array.of(0), bytes));
}

export function derOctetString(bytes: Uint8Array): Uint8Array {
  return tagged(TAG_OCTET_STRING, bytes);
}

export function derNull(): Uint8Array {
  return Uint8Array.of(TAG_NULL, 0);
}

/** An OBJECT IDENTIFIER written in dotted form, such as "1.2.840.113549.1.1.1". */
export function derObjectIdentifier(dotted: string): Uint8Array {
  const arcs = dotted.split('.').map((arc) => {
    if (!/^\d+$/.test(arc)) throw new Error(`Invalid object identifier: ${dotted}`);
    return Number(arc);
  });
  if (arcs.length < 2 || arcs[0] > 2 || (arcs[0] < 2 && arcs[1] > 39) || arcs.some((arc) => !Number.isSafeInteger(arc))) {
    throw new Error(`Invalid object identifier: ${dotted}`);
  }
  const content: number[] = [];
  // The first two arcs share one subidentifier; each subidentifier is base 128, high bit set on all but the last.
  for (const subidentifier of [arcs[0] * 40 + arcs[1], ...arcs.slice(2)]) {
    const digits = [subidentifier % 128];
    for (let rest = Math.floor(subidentifier / 128); rest > 0; rest = Math.floor(rest / 128)) {
      digits.unshift(0x80 | rest % 128);
    }
    content.push(...digits);
  }
  return tagged(TAG_OBJECT_IDENTIFIER, Uint8Array.from(content));
}

export function derSequence(...elements: readonly Uint8Array[]): Uint8Array {
  return tagged(TAG_SEQUENCE, concatBytes(...elements));
}
