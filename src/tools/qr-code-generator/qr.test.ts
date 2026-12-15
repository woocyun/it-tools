import { inflateSync } from 'node:zlib';

import jsQR from 'jsqr';

import { utf8Encode } from '@/encoding/utf8';

import { qrPng, QUIET_ZONE } from './png';
import { encodeQr, ERROR_CORRECTION_LEVELS, type ErrorCorrection, type QrCode } from './qr';

const LEVELS = ERROR_CORRECTION_LEVELS.map((level) => level.value);

function codeFor(text: string, level: ErrorCorrection = 'M'): QrCode {
  const result = encodeQr(text, level);
  if (!result.ok) throw new Error(`Too long: ${result.length} of ${result.limit}`);
  return result.code;
}

/** Reads a PNG written by `qrPng` back into pixels, true for black, with Node's own zlib. */
function readPng(png: Uint8Array): boolean[][] {
  const view = new DataView(png.buffer);
  const size = view.getUint32(16);
  const idat = 8 + 25;
  expect(String.fromCharCode(...png.slice(idat + 4, idat + 8))).toBe('IDAT');
  const lines = inflateSync(png.slice(idat + 8, idat + 8 + view.getUint32(idat)));
  const stride = 1 + Math.ceil(size / 8);
  expect(lines).toHaveLength(stride * size);
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => (lines[y * stride + 1 + (x >> 3)] & (0x80 >> (x & 7))) === 0),
  );
}

/** Scans a PNG with jsQR, which shares no code with the encoder. Returns the bytes it finds. */
function scan(png: Uint8Array): { bytes: number[]; text: string; version: number } | null {
  const pixels = readPng(png);
  const size = pixels.length;
  const rgba = new Uint8ClampedArray(size * size * 4);
  pixels.flat().forEach((black, index) => rgba.fill(black ? 0 : 255, index * 4, index * 4 + 3).fill(255, index * 4 + 3, index * 4 + 4));
  const found = jsQR(rgba, size, size, { inversionAttempts: 'dontInvert' });
  return found && { bytes: found.binaryData, text: found.data, version: found.version };
}

describe('encodeQr', () => {
  const samples = {
    URL: 'https://example.com/path?query=a%20b&x=1#top',
    digits: '01234567890123',
    'capitals and symbols': 'HTTPS://EXAMPLE.COM/A-B $%*+.:1',
    'accents, as short as they get': 'é',
    'several scripts': 'Grüße, Привет, שלום, 日本語, हिन्दी',
    emoji: 'Party 🎉👩‍👩‍👧🇨🇦',
    'spaces and line breaks': '  two\nlines\t\r\n ',
  };

  for (const [name, text] of Object.entries(samples)) {
    it(`makes a code that scans back to the same text: ${name}`, () => {
      for (const level of LEVELS) {
        expect(scan(qrPng(codeFor(text, level), 400))?.text).toBe(text);
      }
    });
  }

  it('stores text as UTF-8', () => {
    const text = 'é日🎉';
    expect(scan(qrPng(codeFor(text), 400))?.bytes).toEqual(Array.from(utf8Encode(text)));
  });

  it('encodes half of a surrogate pair as a replacement character', () => {
    expect(scan(qrPng(codeFor('a\ud83c'), 400))?.text).toBe('a�');
  });

  it('uses the chosen level, also when a stronger one would fit', () => {
    // The two modules at the left of the first format row name the level, under a fixed mask.
    const names: Record<string, ErrorCorrection> = { '11': 'L', '10': 'M', '01': 'Q', '00': 'H' };
    for (const level of LEVELS) {
      const { rows } = codeFor('a', level);
      expect(names[`${Number(rows[8][0])}${Number(rows[8][1])}`]).toBe(level);
    }
  });

  it('makes a larger code for longer text and for stronger correction', () => {
    expect(codeFor('a').size).toBe(21);
    expect(codeFor('a'.repeat(100)).size).toBeGreaterThan(codeFor('a'.repeat(50)).size);
    expect(codeFor('a'.repeat(100), 'H').size).toBeGreaterThan(codeFor('a'.repeat(100), 'L').size);
  });

  // Table 7 of ISO/IEC 18004, version 40.
  const limits: Record<ErrorCorrection, Record<string, number>> = {
    L: { '7': 7089, A: 4296, a: 2953 },
    M: { '7': 5596, A: 3391, a: 2331 },
    Q: { '7': 3993, A: 2420, a: 1663 },
    H: { '7': 3057, A: 1852, a: 1273 },
  };

  for (const level of LEVELS) {
    it(`fills the largest code at level ${level} and refuses one character more`, () => {
      for (const [character, limit] of Object.entries(limits[level])) {
        expect(codeFor(character.repeat(limit), level).size).toBe(177);
        expect(encodeQr(character.repeat(limit + 1), level)).toEqual({ ok: false, length: limit + 1, limit });
      }
    });
  }

  it('scans at the largest size', () => {
    const text = 'Long text. '.repeat(300).slice(0, 2331);
    const found = scan(qrPng(codeFor(text), 960));
    expect(found?.version).toBe(40);
    expect(found?.text).toBe(text);
  });

  it('counts bytes, not characters, against the limit', () => {
    expect(encodeQr('🎉'.repeat(583), 'M')).toEqual({ ok: false, length: 2332, limit: 2331 });
    expect(encodeQr('🎉'.repeat(582), 'M').ok).toBe(true);
  });
});

describe('qrPng', () => {
  it('draws every module as a solid square, inside the quiet zone', () => {
    const code = codeFor('https://example.com');
    const total = code.size + QUIET_ZONE * 2;
    // Sizes that are and are not a whole number of modules.
    for (const size of [total, total * 3, total * 3 + 1, total * 4 - 1]) {
      const scale = Math.floor(size / total);
      const start = Math.floor((size - code.size * scale) / 2);
      expect(start).toBeGreaterThanOrEqual(QUIET_ZONE * scale);
      const expected = Array.from({ length: size }, (_, y) =>
        Array.from(
          { length: size },
          (_, x) => code.rows[Math.floor((y - start) / scale)]?.[Math.floor((x - start) / scale)] ?? false,
        ),
      );
      expect(readPng(qrPng(code, size))).toEqual(expected);
    }
  });

  it('writes the header, checksums and end that PNG requires', () => {
    const png = Buffer.from(qrPng(codeFor('a'), 29));
    expect(png.subarray(0, 33).toString('hex')).toBe(
      '89504e470d0a1a0a' + '0000000d' + '49484452' + '0000001d' + '0000001d' + '0100000000' + crcHex(png.subarray(12, 29)),
    );
    expect(png.subarray(-12).toString('hex')).toBe('0000000049454e44ae426082');
    const idatEnd = png.length - 12;
    expect(png.subarray(idatEnd - 4, idatEnd).toString('hex')).toBe(crcHex(png.subarray(37, idatEnd - 4)));
  });

  it('refuses a size too small for the code', () => {
    expect(() => qrPng(codeFor('a'), 28)).toThrow(RangeError);
  });
});

/** CRC-32, one bit at a time. */
function crcHex(bytes: Uint8Array): string {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}
