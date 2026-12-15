/**
 * Just enough of PDF (ISO 32000) to find signatures: a reader for the objects that hold them and the text strings and
 * dates in them. Signature dictionaries are never inside compressed object streams (their /Contents must sit in the
 * file as bytes the signature leaves out), so they can be found by scanning the file for /ByteRange without reading
 * the cross-reference tables.
 */

export type PdfValue =
  | { kind: 'number'; value: number }
  | { kind: 'name'; value: string }
  | { kind: 'string'; bytes: Uint8Array; start: number; end: number; hex: boolean }
  | { kind: 'array'; items: PdfValue[] }
  | { kind: 'dict'; entries: Map<string, PdfValue>; start: number; end: number }
  | { kind: 'ref'; number: number; generation: number }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'null' };

/** Thrown for syntax this reader does not understand. */
export class PdfSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PdfSyntaxError';
  }
}

const WHITESPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIMITERS = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]);

function isRegular(byte: number | undefined): boolean {
  return byte !== undefined && !WHITESPACE.has(byte) && !DELIMITERS.has(byte);
}

function isDigit(byte: number | undefined): boolean {
  return byte !== undefined && byte >= 0x30 && byte <= 0x39;
}

function hexValue(byte: number): number {
  if (byte >= 0x30 && byte <= 0x39) return byte - 0x30;
  if (byte >= 0x41 && byte <= 0x46) return byte - 0x37;
  if (byte >= 0x61 && byte <= 0x66) return byte - 0x57;
  return -1;
}

/** Text of ASCII bytes. */
export function ascii(bytes: Uint8Array, start = 0, end = bytes.length): string {
  let text = '';
  for (let index = start; index < end; index++) text += String.fromCharCode(bytes[index]);
  return text;
}

/** Finds `needle` (ASCII) in `bytes` from `from`, or -1. */
export function indexOfBytes(bytes: Uint8Array, needle: string, from = 0): number {
  const first = needle.charCodeAt(0);
  for (let at = bytes.indexOf(first, from); at !== -1 && at + needle.length <= bytes.length; at = bytes.indexOf(first, at + 1)) {
    let index = 1;
    while (index < needle.length && bytes[at + index] === needle.charCodeAt(index)) index++;
    if (index === needle.length) return at;
  }
  return -1;
}

/** Every position of `needle` that is followed by a non-regular character (so "/Sig" does not match "/SigFlags"). */
export function findToken(bytes: Uint8Array, needle: string, from = 0, to = bytes.length): number[] {
  const found: number[] = [];
  for (let at = indexOfBytes(bytes, needle, from); at !== -1 && at < to; at = indexOfBytes(bytes, needle, at + 1)) {
    if (!isRegular(bytes[at + needle.length])) found.push(at);
  }
  return found;
}

const MAX_DEPTH = 32;

/** Reads PDF values from bytes, starting at a position. */
export class PdfReader {
  constructor(
    readonly bytes: Uint8Array,
    public at: number,
  ) {}

  skipWhitespace(): void {
    const { bytes } = this;
    while (this.at < bytes.length) {
      const byte = bytes[this.at];
      if (WHITESPACE.has(byte)) {
        this.at++;
      } else if (byte === 0x25) {
        // A comment runs to the end of the line.
        while (this.at < bytes.length && bytes[this.at] !== 0x0a && bytes[this.at] !== 0x0d) this.at++;
      } else {
        return;
      }
    }
  }

  /** A run of regular characters, such as a keyword or number, without moving past it. */
  peekWord(): string {
    let end = this.at;
    while (isRegular(this.bytes[end])) end++;
    return ascii(this.bytes, this.at, end);
  }

  readWord(): string {
    this.skipWhitespace();
    const word = this.peekWord();
    this.at += word.length;
    return word;
  }

  readValue(depth = 0): PdfValue {
    if (depth > MAX_DEPTH) throw new PdfSyntaxError('Objects are nested too deeply');
    this.skipWhitespace();
    const { bytes } = this;
    const byte = bytes[this.at];
    if (byte === undefined) throw new PdfSyntaxError('Unexpected end of file');
    if (byte === 0x2f) return { kind: 'name', value: this.readName() };
    if (byte === 0x28) return this.readLiteralString();
    if (byte === 0x3c) {
      if (bytes[this.at + 1] === 0x3c) return this.readDictionary(depth);
      return this.readHexString();
    }
    if (byte === 0x5b) {
      this.at++;
      const items: PdfValue[] = [];
      for (;;) {
        this.skipWhitespace();
        if (bytes[this.at] === 0x5d) {
          this.at++;
          return { kind: 'array', items };
        }
        items.push(this.readValue(depth + 1));
      }
    }
    const word = this.peekWord();
    if (word === '') throw new PdfSyntaxError(`Unexpected character at byte ${this.at}`);
    this.at += word.length;
    if (word === 'true' || word === 'false') return { kind: 'boolean', value: word === 'true' };
    if (word === 'null') return { kind: 'null' };
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) throw new PdfSyntaxError(`Unexpected "${word.slice(0, 20)}"`);
    const value = Number(word);
    // "12 0 R" is a reference: look ahead without committing.
    if (/^\d+$/.test(word)) {
      const saved = this.at;
      this.skipWhitespace();
      const generation = this.peekWord();
      if (/^\d+$/.test(generation)) {
        this.at += generation.length;
        this.skipWhitespace();
        if (this.peekWord() === 'R') {
          this.at++;
          return { kind: 'ref', number: value, generation: Number(generation) };
        }
      }
      this.at = saved;
    }
    return { kind: 'number', value };
  }

  private readName(): string {
    this.at++;
    let name = '';
    while (isRegular(this.bytes[this.at])) {
      const byte = this.bytes[this.at++];
      if (byte === 0x23) {
        const high = hexValue(this.bytes[this.at] ?? 0);
        const low = hexValue(this.bytes[this.at + 1] ?? 0);
        if (high >= 0 && low >= 0) {
          name += String.fromCharCode(high * 16 + low);
          this.at += 2;
          continue;
        }
      }
      name += String.fromCharCode(byte);
    }
    return name;
  }

  private readDictionary(depth: number): PdfValue {
    const start = this.at;
    this.at += 2;
    const entries = new Map<string, PdfValue>();
    for (;;) {
      this.skipWhitespace();
      const byte = this.bytes[this.at];
      if (byte === 0x3e && this.bytes[this.at + 1] === 0x3e) {
        this.at += 2;
        return { kind: 'dict', entries, start, end: this.at };
      }
      if (byte !== 0x2f) throw new PdfSyntaxError(`Expected a name in a dictionary at byte ${this.at}`);
      const key = this.readName();
      entries.set(key, this.readValue(depth + 1));
    }
  }

  private readHexString(): PdfValue {
    const start = this.at;
    const { bytes } = this;
    const end = bytes.indexOf(0x3e, start + 1);
    if (end === -1) throw new PdfSyntaxError('Unterminated hexadecimal string');
    const out = new Uint8Array(Math.ceil((end - start - 1) / 2));
    let count = 0;
    let high = -1;
    for (let index = start + 1; index < end; index++) {
      const byte = bytes[index];
      if (WHITESPACE.has(byte)) continue;
      const value = hexValue(byte);
      if (value < 0) throw new PdfSyntaxError('Invalid character in a hexadecimal string');
      if (high < 0) {
        high = value;
      } else {
        out[count++] = high * 16 + value;
        high = -1;
      }
    }
    if (high >= 0) out[count++] = high * 16;
    this.at = end + 1;
    return { kind: 'string', bytes: out.subarray(0, count), start, end: this.at, hex: true };
  }

  private readLiteralString(): PdfValue {
    const start = this.at;
    const { bytes } = this;
    const out: number[] = [];
    let nesting = 0;
    this.at++;
    for (;;) {
      if (this.at >= bytes.length) throw new PdfSyntaxError('Unterminated string');
      const byte = bytes[this.at++];
      if (byte === 0x5c) {
        const next = bytes[this.at++];
        const simple: Record<number, number> = { 0x6e: 0x0a, 0x72: 0x0d, 0x74: 0x09, 0x62: 0x08, 0x66: 0x0c, 0x28: 0x28, 0x29: 0x29, 0x5c: 0x5c };
        if (next in simple) {
          out.push(simple[next]);
        } else if (next >= 0x30 && next <= 0x37) {
          let value = next - 0x30;
          for (let digits = 1; digits < 3 && bytes[this.at] >= 0x30 && bytes[this.at] <= 0x37; digits++) {
            value = value * 8 + bytes[this.at++] - 0x30;
          }
          out.push(value & 0xff);
        } else if (next === 0x0d) {
          // A backslash at the end of a line continues the string on the next.
          if (bytes[this.at] === 0x0a) this.at++;
        } else if (next !== 0x0a) {
          out.push(next);
        }
      } else if (byte === 0x28) {
        nesting++;
        out.push(byte);
      } else if (byte === 0x29) {
        if (nesting === 0) break;
        nesting--;
        out.push(byte);
      } else {
        out.push(byte);
      }
    }
    return { kind: 'string', bytes: Uint8Array.from(out), start, end: this.at, hex: false };
  }
}

/** Where an indirect object starts ("12 0 obj") and its value. */
export type PdfObject = { number: number; generation: number; start: number; value: PdfValue; end: number };

/** Reads "n g obj value" at `at`, or returns null if that is not what is there. */
export function readObjectAt(bytes: Uint8Array, at: number): PdfObject | null {
  const reader = new PdfReader(bytes, at);
  const number = reader.readWord();
  const generation = reader.readWord();
  if (!/^\d+$/.test(number) || !/^\d+$/.test(generation) || reader.readWord() !== 'obj') return null;
  try {
    const value = reader.readValue();
    return { number: Number(number), generation: Number(generation), start: at, value, end: reader.at };
  } catch (error) {
    if (error instanceof PdfSyntaxError) return null;
    throw error;
  }
}

/** How far back from a key to look for the start of its object. Signature values can be tens of kilobytes. */
const SEARCH_BACK = 1 << 20;

/**
 * The indirect object that contains `position`, found by looking back for "n g obj". Returns null if none does
 * (for example when the position is inside a stream).
 */
export function objectContaining(bytes: Uint8Array, position: number): PdfObject | null {
  const limit = Math.max(0, position - SEARCH_BACK);
  for (let at = bytes.lastIndexOf(0x6f /* o */, position); at >= limit; at = bytes.lastIndexOf(0x6f, at - 1)) {
    if (bytes[at + 1] !== 0x62 || bytes[at + 2] !== 0x6a || isRegular(bytes[at + 3]) || isRegular(bytes[at - 1])) continue;
    // Back over "n g " before "obj".
    let cursor = at - 1;
    const backOverNumber = (): number => {
      while (cursor >= 0 && WHITESPACE.has(bytes[cursor])) cursor--;
      if (!isDigit(bytes[cursor])) return -1;
      while (cursor > 0 && isDigit(bytes[cursor - 1])) cursor--;
      return cursor--;
    };
    if (backOverNumber() < 0) continue;
    const start = backOverNumber();
    if (start < 0) continue;
    const object = readObjectAt(bytes, start);
    if (object && object.start <= position && object.end > position) return object;
    if (object && object.end <= position) return null;
  }
  return null;
}

/** PDFDocEncoding bytes 0x18-0x1F and 0x80-0xA0 where they differ from Latin-1. */
const PDF_DOC_ENCODING: Record<number, number> = {
  0x18: 0x02d8, 0x19: 0x02c7, 0x1a: 0x02c6, 0x1b: 0x02d9, 0x1c: 0x02dd, 0x1d: 0x02db, 0x1e: 0x02da, 0x1f: 0x02dc,
  0x80: 0x2022, 0x81: 0x2020, 0x82: 0x2021, 0x83: 0x2026, 0x84: 0x2014, 0x85: 0x2013, 0x86: 0x0192, 0x87: 0x2044,
  0x88: 0x2039, 0x89: 0x203a, 0x8a: 0x2212, 0x8b: 0x2030, 0x8c: 0x201e, 0x8d: 0x201c, 0x8e: 0x201d, 0x8f: 0x2018,
  0x90: 0x2019, 0x91: 0x201a, 0x92: 0x2122, 0x93: 0xfb01, 0x94: 0xfb02, 0x95: 0x0141, 0x96: 0x0152, 0x97: 0x0160,
  0x98: 0x0178, 0x99: 0x017d, 0x9a: 0x0131, 0x9b: 0x0142, 0x9c: 0x0153, 0x9d: 0x0161, 0x9e: 0x017e, 0xa0: 0x20ac,
};

/** A PDF text string: UTF-16BE or UTF-8 with a byte order mark, otherwise PDFDocEncoding. */
export function decodeTextString(bytes: Uint8Array): string {
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let text = '';
    for (let index = 2; index + 1 < bytes.length; index += 2) text += String.fromCharCode((bytes[index] << 8) | bytes[index + 1]);
    return text;
  }
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    try {
      return decodeURIComponent(Array.from(bytes.subarray(3), (byte) => `%${byte.toString(16).padStart(2, '0')}`).join(''));
    } catch {
      // Fall through to PDFDocEncoding.
    }
  }
  return Array.from(bytes, (byte) => String.fromCharCode(PDF_DOC_ENCODING[byte] ?? byte)).join('');
}

/** A text value of a dictionary entry, or null if it is missing or not a string. */
export function textEntry(dict: Extract<PdfValue, { kind: 'dict' }>, key: string): string | null {
  const value = dict.entries.get(key);
  return value?.kind === 'string' ? decodeTextString(value.bytes) : null;
}

export function nameEntry(dict: Extract<PdfValue, { kind: 'dict' }>, key: string): string | null {
  const value = dict.entries.get(key);
  return value?.kind === 'name' ? value.value : null;
}

/**
 * A PDF date ("D:YYYYMMDDHHmmSSOHH'mm'"; everything after the year is optional). Without a time zone it is read as
 * UTC. Returns null if it cannot be read.
 */
export function parsePdfDate(text: string): Date | null {
  const match = /^(?:D:)?(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?(?:([Zz+-])(?:(\d\d)'?(\d\d)?'?)?)?\s*$/.exec(text.trim());
  if (!match) return null;
  const [, year, month = '01', day = '01', hour = '00', minute = '00', second = '00', sign, zoneHour = '00', zoneMinute = '00'] = match;
  let time = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  if (sign === '+' || sign === '-') {
    const offset = (Number(zoneHour) * 60 + Number(zoneMinute)) * 60_000;
    time -= sign === '+' ? offset : -offset;
  }
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? null : date;
}
