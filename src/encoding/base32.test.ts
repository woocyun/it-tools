import { base32ToBytes, bytesToBase32 } from './base32';
import { utf8Encode } from './utf8';

/** RFC 4648 section 10. */
const RFC_VECTORS: [string, string][] = [
  ['', ''],
  ['f', 'MY======'],
  ['fo', 'MZXQ===='],
  ['foo', 'MZXW6==='],
  ['foob', 'MZXW6YQ='],
  ['fooba', 'MZXW6YTB'],
  ['foobar', 'MZXW6YTBOI======'],
];

const ALL_BYTES = Uint8Array.from({ length: 256 }, (_, index) => index);

function decoded(input: string): number[] {
  const result = base32ToBytes(input);
  if (!result.ok) throw new Error(`Expected "${input}" to decode, got: ${result.error}`);
  return Array.from(result.bytes);
}

function errorOf(input: string): string {
  const result = base32ToBytes(input);
  if (result.ok) throw new Error(`Expected an error for "${input}"`);
  return result.error;
}

describe('bytesToBase32', () => {
  it('matches the RFC 4648 test vectors', () => {
    for (const [text, encoded] of RFC_VECTORS) {
      expect(bytesToBase32(utf8Encode(text))).toBe(encoded);
    }
  });

  it('leaves the padding out on request', () => {
    expect(bytesToBase32(utf8Encode('foobar'), { padding: false })).toBe('MZXW6YTBOI');
    expect(bytesToBase32(utf8Encode('fooba'), { padding: false })).toBe('MZXW6YTB');
  });

  it('encodes the RFC 4226 test secret', () => {
    expect(bytesToBase32(utf8Encode('12345678901234567890'))).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });
});

describe('base32ToBytes', () => {
  it('decodes the RFC 4648 test vectors, with and without padding', () => {
    for (const [text, encoded] of RFC_VECTORS) {
      expect(decoded(encoded)).toEqual(Array.from(utf8Encode(text)));
      expect(decoded(encoded.replace(/=+$/, ''))).toEqual(Array.from(utf8Encode(text)));
    }
  });

  it('round-trips every byte value at every length up to 10', () => {
    for (let length = 0; length <= 10; length++) {
      for (let start = 0; start + length <= ALL_BYTES.length; start += 7) {
        const bytes = ALL_BYTES.slice(start, start + length);
        expect(decoded(bytesToBase32(bytes))).toEqual(Array.from(bytes));
        expect(decoded(bytesToBase32(bytes, { padding: false }))).toEqual(Array.from(bytes));
      }
    }
    expect(decoded(bytesToBase32(ALL_BYTES))).toEqual(Array.from(ALL_BYTES));
  });

  it('accepts lowercase, spaces and line breaks', () => {
    const expected = Array.from(utf8Encode('12345678901234567890'));
    expect(decoded('gezdgnbvgy3tqojqgezdgnbvgy3tqojq')).toEqual(expected);
    expect(decoded('gezd gnbv gy3t qojq gezd gnbv gy3t qojq')).toEqual(expected);
    expect(decoded(' GEZDGNBV\nGY3TQOJQ\tGEZDGNBVGY3TQOJQ ')).toEqual(expected);
    expect(decoded('mZxW6yQ')).toEqual(Array.from(utf8Encode('foob')));
  });

  it('decodes an empty or blank input to no bytes', () => {
    expect(decoded('')).toEqual([]);
    expect(decoded('   ')).toEqual([]);
  });

  it('names a character outside the alphabet and where it is', () => {
    expect(errorOf('MZXW6YT1')).toBe('Not Base32: "1" at position 8.');
    expect(errorOf('MZXW 0YTB')).toBe('Not Base32: "0" at position 6.');
    expect(errorOf('MZ8W6YTB')).toBe('Not Base32: "8" at position 3.');
    expect(errorOf('MZ=W6YTB')).toBe('Not Base32: "=" before the end at position 3.');
    expect(errorOf('MZXW-6YTB')).toBe('Not Base32: "-" at position 5.');
  });

  it('rejects a length that no number of bytes encodes to', () => {
    for (const input of ['M', 'MZX', 'MZXW6Y', 'MZXW6YTBO']) {
      expect(errorOf(input)).toBe('Not Base32: the length is one character too long or too short.');
    }
  });

  it('rejects wrong padding', () => {
    expect(errorOf('MY=====')).toBe('Not Base32: the "=" padding at the end is wrong.');
    expect(errorOf('MZXW6YTB=')).toBe('Not Base32: the "=" padding at the end is wrong.');
    expect(errorOf('MZXQ======')).toBe('Not Base32: the "=" padding at the end is wrong.');
  });
});
