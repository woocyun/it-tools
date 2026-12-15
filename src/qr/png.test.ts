import { qrPng, QUIET_ZONE } from './png';
import { encodeQr, type QrCode } from './qr';
import { readPng } from './testing';

function codeFor(text: string): QrCode {
  const result = encodeQr(text, 'M');
  if (!result.ok) throw new Error('Too long');
  return result.code;
}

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
