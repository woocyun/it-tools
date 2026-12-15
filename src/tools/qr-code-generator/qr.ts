import { encode } from 'uqr';

import { utf8Encode } from '@/encoding/utf8';

export type ErrorCorrection = 'L' | 'M' | 'Q' | 'H';

/** Error correction levels from weakest to strongest, with the share of a damaged code each can restore. */
export const ERROR_CORRECTION_LEVELS: readonly { value: ErrorCorrection; label: string; percent: number }[] = [
  { value: 'L', label: 'L', percent: 7 },
  { value: 'M', label: 'M', percent: 15 },
  { value: 'Q', label: 'Q', percent: 25 },
  { value: 'H', label: 'H', percent: 30 },
];

/** A square of modules, without the quiet zone. `rows[y][x]` is true where the module is dark. */
export type QrCode = { size: number; rows: readonly (readonly boolean[])[] };

/**
 * How the text is stored. Text of digits only, or of digits, capital letters and a few
 * symbols, is packed more tightly than other text, which is stored as UTF-8 bytes.
 */
type Mode = 'numeric' | 'alphanumeric' | 'byte';

export type QrResult =
  | { ok: true; code: QrCode }
  /** `length` and `limit` count UTF-8 bytes, which for the two packed modes equal characters. */
  | { ok: false; length: number; limit: number };

/** Bytes available for data in version 40, the largest QR code (ISO/IEC 18004, table 7). */
const LARGEST_DATA_BYTES: Record<ErrorCorrection, number> = { L: 2956, M: 2334, Q: 1666, H: 1276 };

/** The most UTF-8 bytes of text in `mode` that fit in a QR code. */
function capacity(mode: Mode, level: ErrorCorrection): number {
  // The data starts with a 4-bit mode and a length, whose size depends on the mode.
  const bits = LARGEST_DATA_BYTES[level] * 8 - 4;
  switch (mode) {
    case 'numeric': {
      // Three digits take 10 bits, two left over take 7 and one takes 4.
      const free = bits - 14;
      const left = free % 10;
      return Math.floor(free / 10) * 3 + (left >= 7 ? 2 : left >= 4 ? 1 : 0);
    }
    case 'alphanumeric': {
      // Two characters take 11 bits and one left over takes 6.
      const free = bits - 13;
      return Math.floor(free / 11) * 2 + (free % 11 >= 6 ? 1 : 0);
    }
    case 'byte':
      return Math.floor((bits - 16) / 8);
  }
}

function modeFor(text: string): Mode {
  if (/^[0-9]*$/.test(text)) return 'numeric';
  if (/^[0-9A-Z $%*+./:-]*$/.test(text)) return 'alphanumeric';
  return 'byte';
}

/**
 * Encodes text, exactly as given, as the smallest QR code that holds it at `level`.
 *
 * Text that needs more than ASCII is stored as plain UTF-8, without the optional marker
 * that names the encoding. Scanners recognize UTF-8 by themselves, and some older ones
 * cannot read the marker.
 */
export function encodeQr(text: string, level: ErrorCorrection): QrResult {
  const mode = modeFor(text);
  const bytes = utf8Encode(text);
  const limit = capacity(mode, level);
  if (bytes.length > limit) return { ok: false, length: bytes.length, limit };
  const { size, data } = encode(mode === 'byte' ? Array.from(bytes) : text, { ecc: level, border: 0 });
  return { ok: true, code: { size, rows: data } };
}
