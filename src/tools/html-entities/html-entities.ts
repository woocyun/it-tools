import { LEGACY_NAMES, NAMED_REFERENCES } from './entity-table';

/** Which characters to escape: only those HTML requires, or also every character outside ASCII. */
export type EscapeScope = 'required' | 'non-ascii';

/** How to write a character outside ASCII: by name where HTML has one, or by its code point. */
export type ReferenceStyle = 'named' | 'decimal' | 'hex';

type Tables = {
  /** Name without `&` and `;` -> characters. */
  named: ReadonlyMap<string, string>;
  /** Names that are also recognized without a semicolon. */
  legacy: ReadonlySet<string>;
  /** Single code point -> the name used to write it. */
  preferredName: ReadonlyMap<number, string>;
};

let tables: Tables | undefined;

/** Parses the table on first use, so opening the app does not pay for it. */
function getTables(): Tables {
  if (tables) return tables;
  const named = new Map<string, string>();
  for (const entry of NAMED_REFERENCES.join(' ').split(' ')) {
    const colon = entry.indexOf(':');
    named.set(entry.slice(0, colon), entry.slice(colon + 1));
  }
  const legacy = new Set(LEGACY_NAMES.join(' ').split(' '));

  const preferredName = new Map<number, string>();
  for (const [name, characters] of named) {
    const code = characters.codePointAt(0)!;
    if (String.fromCodePoint(code) !== characters) continue;
    const current = preferredName.get(code);
    if (current === undefined || preferName(name, current, legacy)) preferredName.set(code, name);
  }

  tables = { named, legacy, preferredName };
  return tables;
}

/**
 * Picks the most familiar of several names for one character: a legacy name such as `eacute` or `nbsp` first, then
 * the shortest, then the one in lowercase.
 */
function preferName(candidate: string, current: string, legacy: ReadonlySet<string>): boolean {
  const legacyCandidate = legacy.has(candidate);
  if (legacyCandidate !== legacy.has(current)) return legacyCandidate;
  if (candidate.length !== current.length) return candidate.length < current.length;
  const lower = candidate.toLowerCase().localeCompare(current.toLowerCase());
  if (lower !== 0) return lower < 0;
  return candidate > current;
}

/** The named character references in the table: every name, including the legacy names without a semicolon. */
export function namedReferences(): { name: string; characters: string }[] {
  const { named, legacy } = getTables();
  const result: { name: string; characters: string }[] = [];
  for (const [name, characters] of named) {
    result.push({ name: `&${name};`, characters });
    if (legacy.has(name)) result.push({ name: `&${name}`, characters });
  }
  return result;
}

const REQUIRED: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes text for HTML. `&`, `<`, `>`, `"` and `'` are always escaped. With the `non-ascii` scope every character
 * above U+007F is escaped too, one reference per code point, so an emoji becomes one reference rather than two.
 */
export function encodeEntities(text: string, scope: EscapeScope, style: ReferenceStyle = 'named'): string {
  const preferredName = scope === 'non-ascii' && style === 'named' ? getTables().preferredName : undefined;
  let out = '';
  for (const char of text) {
    const required = REQUIRED[char];
    if (required !== undefined) {
      out += required;
      continue;
    }
    const code = char.codePointAt(0)!;
    if (scope === 'required' || code < 0x80) {
      out += char;
      continue;
    }
    const name = preferredName?.get(code);
    if (name !== undefined) out += `&${name};`;
    else if (style === 'hex') out += `&#x${code.toString(16).toUpperCase()};`;
    else out += `&#${code};`;
  }
  return out;
}

/**
 * The HTML Standard's replacements for numeric references to C1 control codes, which pages written in Windows-1252
 * used for its printable characters. Codes it does not list (0x81, 0x8D, 0x8F, 0x90, 0x9D) are kept.
 */
const C1_REPLACEMENTS: Readonly<Record<number, number>> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

const REPLACEMENT_CHARACTER = 0xfffd;

/** The character a numeric reference stands for, under the HTML Standard's rules. */
function numericCharacter(code: number): string {
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
    return String.fromCodePoint(REPLACEMENT_CHARACTER);
  }
  return String.fromCodePoint(C1_REPLACEMENTS[code] ?? code);
}

function isAlphanumeric(code: number): boolean {
  return (code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

function isDigit(code: number, hex: boolean): boolean {
  return (
    (code >= 0x30 && code <= 0x39) || (hex && ((code >= 0x41 && code <= 0x46) || (code >= 0x61 && code <= 0x66)))
  );
}

/**
 * Replaces character references with the characters they stand for, as an HTML parser does in text content.
 *
 * Named references are matched against the HTML Standard's full list, taking the longest name that matches, so the
 * legacy names that work without a semicolon do (`&copy2024` is `©2024`). Unknown names are left as they are.
 * Numeric references may omit the semicolon; references to 0, to surrogates or above U+10FFFF become U+FFFD, and
 * those to C1 control codes are read as Windows-1252.
 */
export function decodeEntities(text: string): string {
  let out = '';
  let index = 0;
  while (index < text.length) {
    const amp = text.indexOf('&', index);
    if (amp === -1) break;
    out += text.slice(index, amp);
    const decoded = text.charCodeAt(amp + 1) === 0x23 ? decodeNumeric(text, amp) : decodeNamed(text, amp);
    if (decoded) {
      out += decoded.characters;
      index = decoded.end;
    } else {
      out += '&';
      index = amp + 1;
    }
  }
  return out + text.slice(index);
}

type Decoded = { characters: string; end: number };

/** Reads `&#123;` or `&#x7B;` starting at the `&`. */
function decodeNumeric(text: string, amp: number): Decoded | undefined {
  let index = amp + 2;
  const marker = text.charCodeAt(index);
  const hex = marker === 0x78 || marker === 0x58;
  if (hex) index++;
  const start = index;
  let code = 0;
  while (index < text.length && isDigit(text.charCodeAt(index), hex)) {
    // Past U+10FFFF the value only needs to stay out of range, so stop growing it before it loses precision.
    if (code <= 0x10ffff) code = code * (hex ? 16 : 10) + parseInt(text[index], 16);
    index++;
  }
  if (index === start) return undefined;
  if (text.charCodeAt(index) === 0x3b) index++;
  return { characters: numericCharacter(code), end: index };
}

/** Reads a named reference such as `&eacute;` or `&amp` starting at the `&`. */
function decodeNamed(text: string, amp: number): Decoded | undefined {
  const { named, legacy } = getTables();
  let index = amp + 1;
  while (index < text.length && isAlphanumeric(text.charCodeAt(index))) index++;
  const name = text.slice(amp + 1, index);
  if (name === '') return undefined;

  if (text.charCodeAt(index) === 0x3b) {
    const characters = named.get(name);
    if (characters !== undefined) return { characters, end: index + 1 };
  }
  // Without a semicolon only the legacy names count, and the longest one that starts the run of letters wins.
  for (let length = name.length; length > 0; length--) {
    const prefix = name.slice(0, length);
    if (legacy.has(prefix)) return { characters: named.get(prefix)!, end: amp + 1 + length };
  }
  return undefined;
}
