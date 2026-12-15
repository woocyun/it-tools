/// <reference types="node" />

import { bytesToHex, utf8Decode, utf8Encode } from './utf8';

const SAMPLES = ['', 'hello', 'é', 'naïve café', '€100', '日本語', '😀 grin', 'a\nb\tc', '\u0000', '\u{10ffff}'];

describe('utf8Encode', () => {
  it('agrees with TextEncoder', () => {
    for (const text of SAMPLES) {
      expect(Array.from(utf8Encode(text))).toEqual(Array.from(new TextEncoder().encode(text)));
    }
  });

  it('encodes one, two, three and four byte characters', () => {
    expect(bytesToHex(utf8Encode('A'))).toBe('41');
    expect(bytesToHex(utf8Encode('é'))).toBe('c3 a9');
    expect(bytesToHex(utf8Encode('€'))).toBe('e2 82 ac');
    expect(bytesToHex(utf8Encode('😀'))).toBe('f0 9f 98 80');
  });

  it('replaces a lone surrogate with U+FFFD', () => {
    expect(bytesToHex(utf8Encode('\ud800'))).toBe('ef bf bd');
    expect(Array.from(utf8Encode('a\udc00b'))).toEqual(Array.from(new TextEncoder().encode('a\udc00b')));
  });
});

describe('utf8Decode', () => {
  it('round-trips text', () => {
    for (const text of SAMPLES) {
      expect(utf8Decode(utf8Encode(text))).toBe(text);
    }
  });

  it('agrees with Node on valid input', () => {
    const bytes = Buffer.from('mixed: é € 😀', 'utf8');
    expect(utf8Decode(Uint8Array.from(bytes))).toBe(bytes.toString('utf8'));
  });

  it.each([
    ['a lone continuation byte', [0x80]],
    ['a byte that never appears in UTF-8', [0xff]],
    ['a truncated sequence', [0xe2, 0x82]],
    ['a sequence cut by an ASCII byte', [0xc3, 0x41]],
    ['an overlong two-byte form', [0xc0, 0xaf]],
    ['an overlong three-byte form', [0xe0, 0x80, 0xaf]],
    ['an encoded surrogate', [0xed, 0xa0, 0x80]],
    ['a value past U+10FFFF', [0xf4, 0x90, 0x80, 0x80]],
  ])('rejects %s', (_, bytes) => {
    expect(utf8Decode(Uint8Array.from(bytes))).toBeNull();
  });
});

describe('bytesToHex', () => {
  it('writes lowercase pairs with a separator', () => {
    expect(bytesToHex(Uint8Array.from([0, 15, 255]))).toBe('00 0f ff');
    expect(bytesToHex(Uint8Array.from([0, 15, 255]), '')).toBe('000fff');
    expect(bytesToHex(new Uint8Array(0))).toBe('');
  });
});
