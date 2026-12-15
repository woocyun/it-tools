/// <reference types="node" />

import { base64ToBytes, bytesToBase64 } from './base64';
import { utf8Encode } from './utf8';

const RFC_VECTORS: [string, string][] = [
  ['', ''],
  ['f', 'Zg=='],
  ['fo', 'Zm8='],
  ['foo', 'Zm9v'],
  ['foob', 'Zm9vYg=='],
  ['fooba', 'Zm9vYmE='],
  ['foobar', 'Zm9vYmFy'],
];

const ALL_BYTES = Uint8Array.from({ length: 256 }, (_, index) => index);

function decoded(input: string): number[] {
  const result = base64ToBytes(input);
  if (!result.ok) throw new Error(`Expected "${input}" to decode, got: ${result.error}`);
  return Array.from(result.bytes);
}

function errorOf(input: string): string {
  const result = base64ToBytes(input);
  if (result.ok) throw new Error(`Expected an error for "${input}"`);
  return result.error;
}

describe('bytesToBase64', () => {
  it('matches the RFC 4648 test vectors', () => {
    for (const [text, encoded] of RFC_VECTORS) {
      expect(bytesToBase64(utf8Encode(text))).toBe(encoded);
    }
  });

  it('agrees with Node for every byte value', () => {
    expect(bytesToBase64(ALL_BYTES)).toBe(Buffer.from(ALL_BYTES).toString('base64'));
  });

  it('writes the URL-safe alphabet', () => {
    expect(bytesToBase64(ALL_BYTES, { urlSafe: true })).toBe(
      Buffer.from(ALL_BYTES).toString('base64url') + '==',
    );
    expect(bytesToBase64(Uint8Array.from([0xfb, 0xff]), { urlSafe: true })).toBe('-_8=');
  });

  it('can leave out the padding', () => {
    expect(bytesToBase64(utf8Encode('f'), { padding: false })).toBe('Zg');
    expect(bytesToBase64(utf8Encode('fo'), { padding: false })).toBe('Zm8');
    expect(bytesToBase64(ALL_BYTES, { urlSafe: true, padding: false })).toBe(
      Buffer.from(ALL_BYTES).toString('base64url'),
    );
  });
});

describe('base64ToBytes', () => {
  it('decodes the RFC 4648 test vectors', () => {
    for (const [text, encoded] of RFC_VECTORS) {
      expect(decoded(encoded)).toEqual(Array.from(utf8Encode(text)));
    }
  });

  it('round-trips every byte value in both alphabets, with and without padding', () => {
    for (const urlSafe of [false, true]) {
      for (const padding of [false, true]) {
        expect(decoded(bytesToBase64(ALL_BYTES, { urlSafe, padding }))).toEqual(Array.from(ALL_BYTES));
      }
    }
  });

  it('round-trips every length up to a few blocks', () => {
    for (let length = 0; length <= 12; length++) {
      const bytes = ALL_BYTES.slice(200, 200 + length);
      expect(decoded(bytesToBase64(bytes))).toEqual(Array.from(bytes));
    }
  });

  it('accepts missing padding', () => {
    expect(decoded('Zg')).toEqual([0x66]);
    expect(decoded('Zm8')).toEqual([0x66, 0x6f]);
  });

  it('ignores spaces and line breaks', () => {
    expect(decoded(' Zm9v\nYmFy\r\n')).toEqual(Array.from(utf8Encode('foobar')));
  });

  it('accepts a mix of both alphabets', () => {
    expect(decoded('+/-_')).toEqual(decoded('+/+/'));
  });

  it('rejects characters outside both alphabets, with their position', () => {
    expect(errorOf('Zm9v*mFy')).toBe('Not Base64: "*" at position 5.');
    expect(errorOf('Zg==Zg==')).toBe('Not Base64: "=" before the end at position 3.');
  });

  it('counts positions in the text as typed, spaces included', () => {
    expect(errorOf('Zm 9v\n*')).toBe('Not Base64: "*" at position 7.');
  });

  it('rejects a length no Base64 can have', () => {
    expect(errorOf('Zm9vY')).toContain('length');
  });

  it('rejects wrong padding', () => {
    expect(errorOf('Zg=')).toContain('padding');
    expect(errorOf('Zm9v=')).toContain('padding');
    expect(errorOf('Zg===')).toContain('padding');
  });

  it('decodes empty input to no bytes', () => {
    expect(decoded('')).toEqual([]);
    expect(decoded('  \n')).toEqual([]);
  });
});
