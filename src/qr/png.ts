import type { QrCode } from './qr';

/** Light modules that must surround a QR code for it to scan. */
export const QUIET_ZONE = 4;

/**
 * Draws a QR code in black on white as a square PNG of `pixels` by `pixels`.
 *
 * Every module is the same whole number of pixels, so edges are sharp and there are no
 * gaps. The code is centered, and what is left over widens the quiet zone.
 */
export function qrPng(code: QrCode, pixels: number): Uint8Array {
  const scale = Math.floor(pixels / (code.size + QUIET_ZONE * 2));
  if (scale < 1) throw new RangeError(`A code of ${code.size} modules does not fit in ${pixels} pixels`);
  const start = Math.floor((pixels - code.size * scale) / 2);

  // One bit per pixel, 1 for white. Each line starts with a byte naming its filter, 0 for none.
  const stride = 1 + Math.ceil(pixels / 8);
  const lines = new Uint8Array(stride * pixels).fill(0xff);
  for (let y = 0; y < pixels; y++) lines[y * stride] = 0;

  code.rows.forEach((row, rowIndex) => {
    const first = (start + rowIndex * scale) * stride;
    row.forEach((dark, column) => {
      if (!dark) return;
      const left = start + column * scale;
      for (let x = left; x < left + scale; x++) lines[first + 1 + (x >> 3)] &= ~(0x80 >> (x & 7));
    });
    for (let copy = 1; copy < scale; copy++) {
      lines.copyWithin(first + copy * stride, first, first + stride);
    }
  });

  return concat([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    // Width, height, 1 bit per pixel, grayscale, then the only defined compression and
    // filter methods, and no interlacing.
    chunk('IHDR', concat([uint32(pixels), uint32(pixels), Uint8Array.of(1, 0, 0, 0, 0)])),
    chunk('IDAT', zlibStored(lines)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

/** A PNG chunk: length, type, data and a checksum of the type and data. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = concat([Uint8Array.from(type, (character) => character.charCodeAt(0)), data]);
  return concat([uint32(data.length), body, uint32(crc32(body))]);
}

/**
 * Wraps bytes as a zlib stream without compressing them (RFC 1950 and 1951). At one bit
 * per pixel the image is small enough as it is.
 */
function zlibStored(bytes: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [Uint8Array.of(0x78, 0x01)];
  const longest = 0xffff;
  for (let start = 0; start < bytes.length; start += longest) {
    const block = bytes.subarray(start, start + longest);
    const last = start + longest >= bytes.length;
    const { length } = block;
    // The length is followed by its complement, both with the low byte first.
    parts.push(Uint8Array.of(last ? 1 : 0, length & 255, length >> 8, ~length & 255, (~length >> 8) & 255), block);
  }
  parts.push(uint32(adler32(bytes)));
  return concat(parts);
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  // An index loop, here and below: iterating over this many bytes is slow in Hermes.
  for (let index = 0; index < bytes.length; index++) {
    a = (a + bytes[index]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index++) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 255] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Four bytes with the high byte first. */
function uint32(value: number): Uint8Array {
  return Uint8Array.of(value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}
