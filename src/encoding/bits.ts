/** A byte as eight bits, such as "01000001" for 0x41. */
export function byteToBits(byte: number): string {
  return byte.toString(2).padStart(8, '0');
}

/** Bytes as groups of eight bits, joined by `separator` (a space by default). */
export function bytesToBits(bytes: Uint8Array, separator = ' '): string {
  return Array.from(bytes, byteToBits).join(separator);
}

/** Bytes as three-digit octal numbers, such as "101" for 0x41. */
export function bytesToOctal(bytes: Uint8Array, separator = ' '): string {
  return Array.from(bytes, (byte) => byte.toString(8).padStart(3, '0')).join(separator);
}

export type BitsError =
  | {
      kind: 'character';
      /** The character that is not 0, 1 or whitespace. */
      character: string;
      /** Its position in the text, counted in characters from 1. */
      position: number;
      /** Its line and column, both counted from 1. */
      line: number;
      column: number;
    }
  | {
      kind: 'length';
      /** How many bits were found. */
      bits: number;
    };

const WHITESPACE = /\s/;

/**
 * Reads bits written as 0 and 1, with any whitespace, or none, between them,
 * eight bits to a byte, most significant bit first.
 */
export function bitsToBytes(text: string): { ok: true; bytes: Uint8Array } | { ok: false; error: BitsError } {
  const bits: number[] = [];
  let position = 0;
  let line = 1;
  let column = 0;
  for (const character of text) {
    position += 1;
    column += 1;
    if (character === '0' || character === '1') {
      bits.push(character === '1' ? 1 : 0);
    } else if (character === '\n') {
      line += 1;
      column = 0;
    } else if (!WHITESPACE.test(character)) {
      return { ok: false, error: { kind: 'character', character, position, line, column } };
    }
  }
  if (bits.length % 8 !== 0) return { ok: false, error: { kind: 'length', bits: bits.length } };
  const bytes = new Uint8Array(bits.length / 8);
  for (let index = 0; index < bits.length; index++) {
    bytes[index >> 3] = (bytes[index >> 3] << 1) | bits[index];
  }
  return { ok: true, bytes };
}
