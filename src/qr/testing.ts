import { inflateSync } from 'node:zlib';

import jsQR from 'jsqr';

/**
 * Helpers for tests only: they use Node and a development dependency, so the app must not import them.
 */

/** Reads a PNG written by `qrPng` back into pixels, true for black, with Node's own zlib. */
export function readPng(png: Uint8Array): boolean[][] {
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
export function scan(png: Uint8Array): { bytes: number[]; text: string; version: number } | null {
  const pixels = readPng(png);
  const size = pixels.length;
  const rgba = new Uint8ClampedArray(size * size * 4);
  pixels.flat().forEach((black, index) => rgba.fill(black ? 0 : 255, index * 4, index * 4 + 3).fill(255, index * 4 + 3, index * 4 + 4));
  const found = jsQR(rgba, size, size, { inversionAttempts: 'dontInvert' });
  return found && { bytes: found.binaryData, text: found.data, version: found.version };
}
