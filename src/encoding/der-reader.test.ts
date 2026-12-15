import { hexToBytes } from '@/crypto/hash';

import { derInteger, derObjectIdentifier, derOctetString, derSequence } from './der';
import {
  DerError,
  children,
  contentBytes,
  elementBytes,
  readBitString,
  readElement,
  readInteger,
  readObjectIdentifier,
  readOctetString,
  readString,
  readTime,
} from './der-reader';

const element = (hex: string) => readElement(hexToBytes(hex));

describe('readElement', () => {
  it('reads short and long lengths', () => {
    const short = element('0403010203');
    expect(short).toMatchObject({ tagClass: 'universal', constructed: false, tag: 4, contentStart: 2, end: 5 });
    const long = derOctetString(new Uint8Array(300));
    expect(readElement(long)).toMatchObject({ contentStart: 4, end: 304 });
  });

  it('reads context tags and high tag numbers', () => {
    expect(element('a0020500')).toMatchObject({ tagClass: 'context', constructed: true, tag: 0 });
    expect(element('9f81000100')).toMatchObject({ tagClass: 'context', tag: 128, contentStart: 4 });
  });

  it('reads BER indefinite lengths', () => {
    // SEQUENCE (indefinite) { INTEGER 5, OCTET STRING (constructed, indefinite) { "ab", "c" } }
    const value = element('308002010524800402616204016300000000' + '0000');
    expect(value.end).toBe(18);
    const [integer, octets] = children(value);
    expect(readInteger(integer)).toBe(5n);
    expect(Array.from(readOctetString(octets))).toEqual([0x61, 0x62, 0x63]);
  });

  it('ignores bytes after the element, such as zero padding', () => {
    const value = element('0500000000');
    expect(elementBytes(value)).toEqual(Uint8Array.of(5, 0));
  });

  it('rejects truncated and malformed input', () => {
    expect(() => element('0405010203')).toThrow(DerError);
    expect(() => element('30')).toThrow('Unexpected end');
    expect(() => element('0480')).toThrow('Indefinite length on a primitive');
    expect(() => element('3080020101')).toThrow('Missing end of contents');
    expect(() => element('0485ffffffffff')).toThrow('Length too large');
  });
});

describe('values', () => {
  it('reads integers, negative ones in two complement', () => {
    for (const value of [0n, 1n, 127n, 128n, 255n, 256n, 2n ** 64n + 3n]) {
      expect(readInteger(readElement(derInteger(value)))).toBe(value);
    }
    expect(readInteger(element('0201ff'))).toBe(-1n);
    expect(readInteger(element('020180'))).toBe(-128n);
  });

  it('reads object identifiers written by the encoder', () => {
    for (const oid of ['1.2.840.113549.1.1.11', '2.5.4.3', '2.16.840.1.101.3.4.2.1', '1.3.132.0.34', '2.999.1', '0.9.2342.19200300.100.1.25']) {
      expect(readObjectIdentifier(readElement(derObjectIdentifier(oid)))).toBe(oid);
    }
    expect(() => readObjectIdentifier(element('060188'))).toThrow('Malformed');
  });

  it('reads bit strings of whole bytes only', () => {
    expect(Array.from(readBitString(element('030300abcd')))).toEqual([0xab, 0xcd]);
    expect(() => readBitString(element('030304abcd'))).toThrow('whole bytes');
  });

  it('reads the string types used in names', () => {
    expect(readString(element('0c05c3a96cc3a8'))).toBe('élè');
    expect(readString(element('130441424344'))).toBe('ABCD');
    expect(readString(element('1e0400e90041'))).toBe('éA');
    expect(readString(element('1c080001f60000000041'))).toBe('\u{1f600}A');
    expect(readString(element('020101'))).toBeNull();
  });

  it('reads UTCTime with the RFC 5280 century rule, and GeneralizedTime', () => {
    const utc = (text: string) => readTime(readElement(Uint8Array.of(0x17, text.length, ...Array.from(text, (c) => c.charCodeAt(0)))));
    const generalized = (text: string) => readTime(readElement(Uint8Array.of(0x18, text.length, ...Array.from(text, (c) => c.charCodeAt(0)))));
    expect(utc('491231235959Z').toISOString()).toBe('2049-12-31T23:59:59.000Z');
    expect(utc('500101000000Z').toISOString()).toBe('1950-01-01T00:00:00.000Z');
    expect(utc('2601011200+0100').toISOString()).toBe('2026-01-01T11:00:00.000Z');
    expect(generalized('20260102030405Z').toISOString()).toBe('2026-01-02T03:04:05.000Z');
    expect(generalized('20260102030405.25Z').toISOString()).toBe('2026-01-02T03:04:05.250Z');
    expect(generalized('20260102030405-0230').toISOString()).toBe('2026-01-02T05:34:05.000Z');
    expect(() => utc('2601011200')).toThrow('Malformed');
  });

  it('gives content bytes and nested children', () => {
    const value = readElement(derSequence(derInteger(1n), derOctetString(Uint8Array.of(9))));
    const [, octets] = children(value);
    expect(Array.from(contentBytes(octets))).toEqual([9]);
  });
});
