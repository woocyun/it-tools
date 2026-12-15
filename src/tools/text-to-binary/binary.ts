import { bitsToBytes, bytesToBits, bytesToOctal, byteToBits } from '@/encoding/bits';
import { bytesToHex, utf8DecodeStrict, utf8Encode, type Utf8Error } from '@/encoding/utf8';

/**
 * How bytes are separated: by spaces, not at all, or one character per line
 * (bytes of one character separated by spaces), so that characters taking
 * several bytes stand out.
 */
export type Layout = 'spaces' | 'none' | 'characters';

export type Encoded = {
  binary: string;
  hex: string;
  octal: string;
  /** Characters, counted as Unicode code points. */
  characters: number;
  bytes: number;
  /** Whether any character took more than one byte. */
  multiByte: boolean;
};

/** Encodes text as UTF-8 and writes its bytes in binary, hexadecimal and octal. */
export function textToBinary(text: string, layout: Layout): Encoded {
  const groups = Array.from(text, (character) => utf8Encode(character));
  const bytes = groups.reduce((sum, group) => sum + group.length, 0);
  const multiByte = groups.some((group) => group.length > 1);
  if (layout === 'characters') {
    return {
      binary: groups.map((group) => bytesToBits(group)).join('\n'),
      hex: groups.map((group) => bytesToHex(group)).join('\n'),
      octal: groups.map((group) => bytesToOctal(group)).join('\n'),
      characters: groups.length,
      bytes,
      multiByte,
    };
  }
  const all = utf8Encode(text);
  const separator = layout === 'spaces' ? ' ' : '';
  return {
    binary: bytesToBits(all, separator),
    hex: bytesToHex(all, separator),
    octal: bytesToOctal(all, separator),
    characters: groups.length,
    bytes,
    multiByte,
  };
}

export type Decoded = { ok: true; text: string; bytes: number } | { ok: false; error: string };

/** Reads bits (any whitespace or none between them) as UTF-8 text. */
export function binaryToText(input: string): Decoded {
  const read = bitsToBytes(input);
  if (!read.ok) {
    const error = read.error;
    if (error.kind === 'character') {
      const where = error.line > 1 ? `line ${error.line}, column ${error.column}` : `character ${error.position}`;
      return { ok: false, error: `${showCharacter(error.character)} at ${where} is not 0 or 1.` };
    }
    const left = error.bits % 8;
    return {
      ok: false,
      error:
        `${plural(error.bits, 'bit')} is not a whole number of bytes: the last byte has ${plural(left, 'bit')} ` +
        `of 8.`,
    };
  }
  const decoded = utf8DecodeStrict(read.bytes);
  if (!decoded.ok) return { ok: false, error: `Not valid UTF-8: ${describeUtf8Error(read.bytes, decoded.error)}` };
  return { ok: true, text: decoded.text, bytes: read.bytes.length };
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** A character in quotes, or its code point if it would not show. */
function showCharacter(character: string): string {
  if (/[\p{C}\p{Z}]/u.test(character)) {
    return `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return `\u201c${character}\u201d`;
}

/** Bytes are numbered from 1 on screen. */
function byteName(bytes: Uint8Array, index: number): string {
  return `byte ${index + 1} (${byteToBits(bytes[index])})`;
}

function sequenceLength(lead: number): number {
  if (lead >= 0xf0) return 4;
  if (lead >= 0xe0) return 3;
  return 2;
}

function describeUtf8Error(bytes: Uint8Array, error: Utf8Error): string {
  const start = byteName(bytes, error.start);
  const from = `the character starting at byte ${error.start + 1}`;
  switch (error.reason) {
    case 'unexpected-continuation':
      return `${start} is a continuation byte (10xxxxxx) with no lead byte before it.`;
    case 'invalid-byte':
      return `${start} never appears in UTF-8.`;
    case 'missing-continuation':
      return (
        `${start} starts a ${sequenceLength(bytes[error.start])}-byte character, but ${byteName(bytes, error.at)} ` +
        `is not a continuation byte (10xxxxxx).`
      );
    case 'truncated':
      return `${start} starts a ${sequenceLength(bytes[error.start])}-byte character, but the bytes end first.`;
    case 'overlong':
      return `${from} uses more bytes than it needs (an overlong encoding).`;
    case 'surrogate':
      return `${from} encodes a surrogate (U+D800 to U+DFFF), which UTF-8 does not allow.`;
    case 'too-large':
      return `${from} is past U+10FFFF, the last code point.`;
  }
}
