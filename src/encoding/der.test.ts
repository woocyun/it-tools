import {
  concatBytes,
  derBitString,
  derInteger,
  derLength,
  derNull,
  derObjectIdentifier,
  derOctetString,
  derSequence,
} from './der';

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

describe('derLength', () => {
  it('uses the short form below 128 and the long form from 128', () => {
    expect(hex(derLength(0))).toBe('00');
    expect(hex(derLength(127))).toBe('7f');
    expect(hex(derLength(128))).toBe('8180');
    expect(hex(derLength(255))).toBe('81ff');
    expect(hex(derLength(256))).toBe('820100');
    expect(hex(derLength(0x12345))).toBe('83012345');
  });

  it('rejects a negative or fractional length', () => {
    expect(() => derLength(-1)).toThrow();
    expect(() => derLength(1.5)).toThrow();
  });
});

describe('derInteger', () => {
  it('writes the fewest bytes, adding a zero byte when the top bit is set', () => {
    expect(hex(derInteger(0n))).toBe('020100');
    expect(hex(derInteger(127n))).toBe('02017f');
    expect(hex(derInteger(128n))).toBe('02020080');
    expect(hex(derInteger(256n))).toBe('02020100');
    expect(hex(derInteger(65537n))).toBe('0203010001');
  });

  it('writes a long length for a 2048-bit number', () => {
    const encoded = derInteger((1n << 2047n) + 1n);
    // 256 bytes with the top bit set, so 257 with the leading zero.
    expect(hex(encoded.slice(0, 5))).toBe('0282010100');
    expect(encoded).toHaveLength(4 + 257);
  });

  it('rejects a negative number', () => {
    expect(() => derInteger(-1n)).toThrow();
  });
});

describe('derObjectIdentifier', () => {
  it('encodes rsaEncryption and other identifiers', () => {
    expect(hex(derObjectIdentifier('1.2.840.113549.1.1.1'))).toBe('06092a864886f70d010101');
    // sha256WithRSAEncryption, id-sha256 and a first arc of 2.
    expect(hex(derObjectIdentifier('1.2.840.113549.1.1.11'))).toBe('06092a864886f70d01010b');
    expect(hex(derObjectIdentifier('2.16.840.1.101.3.4.2.1'))).toBe('0609608648016503040201');
    expect(hex(derObjectIdentifier('2.999.3'))).toBe('0603883703');
  });

  it('rejects malformed identifiers', () => {
    for (const dotted of ['', '1', '3.1', '1.40', '1.2.x', '1..2']) {
      expect(() => derObjectIdentifier(dotted)).toThrow();
    }
  });
});

describe('the other types', () => {
  it('encode NULL, OCTET STRING, BIT STRING and SEQUENCE', () => {
    expect(hex(derNull())).toBe('0500');
    expect(hex(derOctetString(Uint8Array.of(1, 2)))).toBe('04020102');
    expect(hex(derBitString(Uint8Array.of(0xff)))).toBe('030200ff');
    expect(hex(derSequence(derInteger(1n), derNull()))).toBe('3005020101' + '0500');
    expect(hex(derSequence())).toBe('3000');
  });

  it('joins bytes', () => {
    expect(hex(concatBytes(Uint8Array.of(1), new Uint8Array(0), Uint8Array.of(2, 3)))).toBe('010203');
  });
});
