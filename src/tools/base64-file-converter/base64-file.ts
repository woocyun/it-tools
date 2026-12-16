import { base64ToBytes } from '@/encoding/base64';
import { HEADER_LENGTH, detectFileType, typeFromMime, type DetectedType, type FileType } from '@/file-type/detect';

/** The largest file the tool encodes or decodes. Files shows sizes in decimal units, so this does too. */
export const MAX_FILE_BYTES = 10_000_000;

export const MAX_FILE_LABEL = '10 MB';

/** Characters of a long result shown on screen; copying always copies all of it. */
export const PREVIEW_CHARACTERS = 600;

/** Pasted text longer than this is kept out of the text field, which grows with its text and slows down. */
export const LONG_INPUT_CHARACTERS = 3000;

/** "512 bytes", "1.2 KB", "3.4 MB", in decimal units as Files shows them. */
export function formatFileSize(count: number): string {
  if (count < 1000) return `${count} byte${count === 1 ? '' : 's'}`;
  if (count < 1_000_000) return `${(count / 1000).toFixed(1)} KB`;
  return `${(count / 1_000_000).toFixed(1)} MB`;
}

/** "1,234,567": a count in digits grouped by thousands. */
export function formatCount(count: number): string {
  return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export type EncodeOptions = {
  /** Use `-` and `_` in place of `+` and `/`, with no `=` padding (RFC 4648 section 5). */
  urlSafe: boolean;
  /** Break lines every 76 characters, as MIME email does (RFC 2045). */
  lineBreaks: boolean;
};

export const MIME_LINE_LENGTH = 76;

/** Formats standard, padded Base64 (as the file system gives it) with the chosen alphabet and line breaks. */
export function formatBase64(standard: string, { urlSafe, lineBreaks }: EncodeOptions): string {
  let text = urlSafe ? standard.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_') : standard;
  if (lineBreaks && text.length > MIME_LINE_LENGTH) {
    const lines: string[] = [];
    for (let index = 0; index < text.length; index += MIME_LINE_LENGTH) lines.push(text.slice(index, index + MIME_LINE_LENGTH));
    text = lines.join('\n');
  }
  return text;
}

/** A data URI for standard Base64. */
export function dataUri(mime: string, standard: string): string {
  return `data:${mime};base64,${standard}`;
}

/** The start of a long text for the screen, or all of it when it is short. */
export function previewText(text: string, limit = PREVIEW_CHARACTERS): { text: string; truncated: boolean } {
  if (text.length <= limit) return { text, truncated: false };
  return { text: `${text.slice(0, limit)}…`, truncated: true };
}

/** The first bytes of the file standard Base64 encodes: enough to detect its type. */
export function headerBytes(standard: string): Uint8Array {
  // Four characters hold three bytes; the slice ends on a whole group so padding is never cut.
  const characters = Math.ceil(HEADER_LENGTH / 3) * 4;
  const decoded = base64ToBytes(standard.slice(0, characters));
  return decoded.ok ? decoded.bytes : new Uint8Array(0);
}

/** Number of bytes standard, padded (or unpadded) Base64 with no whitespace decodes to. */
export function decodedLength(compact: string): number {
  const body = compact.replace(/=+$/, '');
  return Math.floor((body.length * 3) / 4);
}

/** A type found as `detectFileType` finds one, or as a data URI declares it. */
export type DecodedType = FileType & { source: DetectedType['source'] | 'declared' };

/** A file read from Base64 that the tool can show and save. */
export type DecodedFile = {
  /** The data as standard, padded Base64 with no whitespace, ready for the file system and data URIs. */
  base64: string;
  size: number;
  type: DecodedType;
  /** The MIME type a data URI named, if the input was one. */
  declaredMime: string | null;
};

export type DecodeResult = { ok: true; file: DecodedFile } | { ok: false; error: string };

const DATA_URI = /^\s*data:([^,]*?),/i;

/** Shows a character in a message: printable ones in quotes, others by code point. */
function showCharacter(character: string): string {
  const code = character.codePointAt(0) ?? 0;
  if (/[\p{C}\p{Z}]/u.test(character)) return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
  return `"${character}"`;
}

/**
 * Reads pasted Base64 or a `data:` URI. Whitespace is ignored, both alphabets are accepted (even mixed), and padding is
 * optional but must be right when present. Error positions count every character of the input from 1.
 */
export function decodeInput(input: string): DecodeResult {
  let start = 0;
  let declaredMime: string | null = null;
  const uri = DATA_URI.exec(input);
  if (uri) {
    const parameters = uri[1].split(';').map((part) => part.trim());
    if (!parameters.some((part) => part.toLowerCase() === 'base64')) {
      return { ok: false, error: 'This data URI is not Base64: it has no ";base64" before the comma.' };
    }
    declaredMime = parameters[0] === '' ? null : parameters[0].toLowerCase();
    start = uri[0].length;
  }

  // Finds the first character that is not Base64 or whitespace, and checks "=" appears only at the end.
  const invalid = /[^A-Za-z0-9+/\-_=\s]/g;
  invalid.lastIndex = start;
  const bad = invalid.exec(input);
  if (bad) {
    const character = String.fromCodePoint(input.codePointAt(bad.index) ?? 0);
    return { ok: false, error: `Not Base64: ${showCharacter(character)} at position ${positionOf(input, bad.index)}.` };
  }
  const compact = input.slice(start).replace(/\s+/g, '');
  if (compact === '') return { ok: false, error: uri ? 'The data URI holds no data.' : 'There is no Base64 to decode.' };
  const body = compact.replace(/=+$/, '');
  const earlyPad = body.indexOf('=');
  if (earlyPad >= 0) {
    return { ok: false, error: `Not Base64: "=" before the end at position ${positionOf(input, nthNonSpace(input, start, earlyPad))}.` };
  }
  if (body.length % 4 === 1) {
    return { ok: false, error: 'Not Base64: the length is one character too long or too short.' };
  }
  const padding = compact.length - body.length;
  if (padding > 0 && (padding > 2 || compact.length % 4 !== 0)) {
    return { ok: false, error: 'Not Base64: the "=" padding at the end is wrong.' };
  }

  const standard = body.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (body.length % 4)) % 4);
  const size = decodedLength(standard);
  const detected = detectFileType(headerBytes(standard));
  let type: DecodedType = detected;
  if (detected.source === 'unknown' && declaredMime) {
    const known = typeFromMime(declaredMime);
    type = known
      ? { ...known, source: 'declared' }
      : { mime: declaredMime, name: declaredMime, extension: 'bin', source: 'declared' };
  }
  return { ok: true, file: { base64: standard, size, type, declaredMime } };
}

/** Position, counted in code points from 1, of the UTF-16 index `index`. */
function positionOf(input: string, index: number): number {
  return Array.from(input.slice(0, index)).length + 1;
}

/** UTF-16 index in `input` of the `n`th (from 0) non-whitespace character at or after `from`. */
function nthNonSpace(input: string, from: number, n: number): number {
  let seen = 0;
  for (let index = from; index < input.length; index++) {
    if (/\s/.test(input[index])) continue;
    if (seen === n) return index;
    seen++;
  }
  return input.length;
}

/**
 * A safe name for a file to save: no folders, no leading points, and the type's extension added when the name has none.
 */
export function fileNameFor(name: string, extension: string): string {
  let clean = name.replace(/[/\\:\u0000-\u001f]/g, '-').trim().replace(/^\.+/, '');
  if (clean === '') clean = 'file';
  if (!/\.[A-Za-z0-9]{1,10}$/.test(clean)) clean += `.${extension}`;
  return clean;
}

/** A sentence on where a detected type came from. */
export function typeSourceNote(source: DecodedType['source']): string {
  switch (source) {
    case 'content':
      return 'Found from the first bytes';
    case 'extension':
      return 'Found from the name';
    case 'declared':
      return 'As the data URI declares';
    case 'unknown':
      return 'Not recognized';
  }
}
