/// <reference types="node" />

import { bytesToHex, utf8Decode, utf8DecodeLenient, utf8DecodeStrict, utf8Encode } from './utf8';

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

describe('utf8DecodeLenient', () => {
  it('decodes valid input like utf8Decode', () => {
    for (const text of SAMPLES) {
      expect(utf8DecodeLenient(utf8Encode(text))).toBe(text);
    }
  });

  it.each([
    ['a lone continuation byte', [0x41, 0x80, 0x42], 'A\ufffdB'],
    ['a truncated sequence at the end', [0xe2, 0x82], '\ufffd'],
    ['a sequence cut by an ASCII byte', [0xc3, 0x41], '\ufffdA'],
    ['an overlong form, byte by byte', [0xc0, 0xaf], '\ufffd\ufffd'],
    ['an encoded surrogate, byte by byte', [0xed, 0xa0, 0x80], '\ufffd\ufffd\ufffd'],
    ['a value past U+10FFFF', [0xf4, 0x90, 0x80, 0x80], '\ufffd\ufffd\ufffd\ufffd'],
  ])('replaces %s with U+FFFD', (_, bytes, text) => {
    expect(utf8DecodeLenient(Uint8Array.from(bytes))).toBe(text);
  });

  it('agrees with TextDecoder on every pair and many triples of bytes', () => {
    const decoder = new TextDecoder();
    const interesting = [0x00, 0x41, 0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xe1, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf4, 0xf5, 0xff];
    for (const a of interesting) {
      for (const b of interesting) {
        for (const c of [undefined, ...interesting]) {
          const bytes = Uint8Array.from(c === undefined ? [a, b] : [a, b, c]);
          expect(utf8DecodeLenient(bytes)).toBe(decoder.decode(bytes));
        }
      }
    }
  });
});

describe('bytesToHex', () => {
  it('writes lowercase pairs with a separator', () => {
    expect(bytesToHex(Uint8Array.from([0, 15, 255]))).toBe('00 0f ff');
    expect(bytesToHex(Uint8Array.from([0, 15, 255]), '')).toBe('000fff');
    expect(bytesToHex(new Uint8Array(0))).toBe('');
  });
});

describe('utf8DecodeStrict', () => {
  const error = (bytes: number[]) => {
    const result = utf8DecodeStrict(Uint8Array.from(bytes));
    return result.ok ? null : result.error;
  };

  it('decodes valid text', () => {
    for (const text of SAMPLES) {
      expect(utf8DecodeStrict(utf8Encode(text))).toEqual({ ok: true, text });
    }
  });

  it('says where and why the bytes are not UTF-8', () => {
    expect(error([0x41, 0xa9])).toEqual({ reason: 'unexpected-continuation', start: 1, at: 1 });
    expect(error([0xc0, 0x80])).toEqual({ reason: 'invalid-byte', start: 0, at: 0 });
    expect(error([0x41, 0xff])).toEqual({ reason: 'invalid-byte', start: 1, at: 1 });
    expect(error([0x41, 0xc3, 0x41])).toEqual({ reason: 'missing-continuation', start: 1, at: 2 });
    expect(error([0xe2, 0x82, 0x41])).toEqual({ reason: 'missing-continuation', start: 0, at: 2 });
    expect(error([0x41, 0xe2, 0x82])).toEqual({ reason: 'truncated', start: 1, at: 1 });
    expect(error([0xe0, 0x80, 0x80])).toEqual({ reason: 'overlong', start: 0, at: 0 });
    expect(error([0xf0, 0x80, 0x80, 0x80])).toEqual({ reason: 'overlong', start: 0, at: 0 });
    expect(error([0xed, 0xa0, 0x80])).toEqual({ reason: 'surrogate', start: 0, at: 0 });
    expect(error([0xf4, 0x90, 0x80, 0x80])).toEqual({ reason: 'too-large', start: 0, at: 0 });
  });

  it('agrees with utf8Decode on what is valid', () => {
    const cases = [[0xc3], [0xc3, 0xa9], [0x80], [0xf0, 0x9f, 0x98, 0x80], [0xf0, 0x9f, 0x98]];
    for (const bytes of cases) {
      const strict = utf8DecodeStrict(Uint8Array.from(bytes));
      expect(strict.ok ? strict.text : null).toBe(utf8Decode(Uint8Array.from(bytes)));
    }
  });
});
