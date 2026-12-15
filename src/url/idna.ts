// The "domain to ASCII" step of the URL Standard, which applies UTS #46
// (Unicode IDNA Compatibility Processing) to a host name.
//
// UTS #46 maps every code point through a table of about 9,000 ranges. This
// file has no table: it maps with Unicode normalization and case conversion,
// which agree with the table for letters, digits, marks and symbols, and it
// says when a host holds a code point it cannot vouch for, so the ASCII form
// of such a host is not presented as certain.

import { punycodeDecode, punycodeEncode } from './punycode';

export type DomainResult =
  | {
      ok: true;
      /** The host as it appears in the URL. */
      ascii: string;
      /**
       * Whether `ascii` is certain. A host that holds code points this mapping
       * cannot vouch for, and is not all ASCII to begin with, may map
       * differently, or not be allowed, in a browser.
       */
      certain: boolean;
      /** The host with each `xn--` label decoded. */
      unicode: string;
    }
  | { ok: false; error: string };

/**
 * Code points that UTS #46 removes: soft hyphen, zero-width space, variation
 * selectors, Hangul and Khmer fillers and the like.
 */
const IGNORED =
  /[\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180d\u180f\u200b\u2060\u2064\u3164\ufe00-\ufe0f\ufeff\uffa0\u{1bca0}-\u{1bca3}\u{e0100}-\u{e01ef}]/gu;

/**
 * Letters that case folding, which UTS #46 uses, maps differently from
 * lowercasing: the lunate sigma, the mathematical final sigmas and the old
 * Cyrillic letter forms. The iota subscript is handled in `map`.
 */
const FOLDED: Readonly<Record<string, string>> = {
  '\u03f2': '\u03c3',
  '\u{1d6d3}': '\u03c3',
  '\u{1d70d}': '\u03c3',
  '\u{1d747}': '\u03c3',
  '\u{1d781}': '\u03c3',
  '\u{1d7bb}': '\u03c3',
  '\u1c80': '\u0432',
  '\u1c81': '\u0434',
  '\u1c82': '\u043e',
  '\u1c83': '\u0441',
  '\u1c84': '\u0442',
  '\u1c85': '\u0442',
  '\u1c86': '\u044a',
  '\u1c87': '\u0463',
  '\u1c88': '\ua64b',
};

/**
 * Code points that are not allowed in a host: the replacement character
 * (which also stands in for bytes that were not UTF-8), the object
 * replacement character and the ideographic description characters.
 */
const DISALLOWED = /[\u2ff0-\u2fff\u31ef\ufffc\ufffd]/;

/** Full stops that separate labels. Every other character that normalizes to one is disallowed. */
const FULL_STOPS = /[.\u3002\uff0e\uff61]/;

/**
 * Code points whose UTS #46 status this mapping gets right once they are
 * mapped: lowercase and uncased letters, marks, decimal digits and symbols.
 */
const KNOWN = /^[\p{Ll}\p{Lo}\p{Lm}\p{Mn}\p{Mc}\p{Nd}\p{So}\p{Sm}\p{Sk}\p{Sc}\p{Pd}\p{Po}]$/u;

/** Right-to-left scripts, which bring in the Bidi rule of RFC 5893. */
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;

/** Joiners, whose validity depends on the letters around them. */
const JOINERS = /[\u200c\u200d]/;

/** Cherokee, whose lowercase letters UTS #46 maps to uppercase. */
const CHEROKEE = /[\u13a0-\u13ff\uab70-\uabbf]/;

/**
 * Supplementary-plane characters whose normalization changes them, encoded
 * long enough ago that every platform maps them alike: mathematical letters
 * and digits, enclosed letters, musical symbols, Arabic mathematical letters,
 * segmented digits and CJK compatibility ideographs.
 */
const SETTLED_NORMALIZATION =
  /[\u{1d15e}-\u{1d1c0}\u{1d400}-\u{1d7ff}\u{1ee00}-\u{1eeff}\u{1f100}-\u{1f1ff}\u{1fbf0}-\u{1fbf9}\u{2f800}-\u{2fa1f}]/u;

/**
 * Recent blocks of modifier letters and legacy-computing symbols whose
 * compatibility mappings a platform may not have yet.
 */
const RECENT_COMPATIBILITY = /[\u{10780}-\u{107bf}\u{1cc00}-\u{1cebf}\u{1e030}-\u{1e08f}]/u;

/**
 * Whether the platform's normalization can be trusted with this code point.
 * Normalization comes from the operating system, which can lag the Unicode
 * version the rest of the engine knows. On iOS 27, for example, the Kirat Rai
 * vowels of Unicode 16 are decomposed but never recomposed.
 */
function normalizesReliably(char: string): boolean {
  if (char.codePointAt(0)! < 0x10000) return true;
  if (RECENT_COMPATIBILITY.test(char)) return false;
  return char.normalize('NFKC') === char || SETTLED_NORMALIZATION.test(char);
}

const COMBINING_MARK = /^\p{M}/u;

function lowercase(text: string): string {
  // One code point at a time, so a final sigma is not given special treatment.
  return Array.from(text, (char) => char.toLowerCase()).join('');
}

/** UTS #46 mapping, approximated: case folding and compatibility normalization. */
function map(domain: string): string {
  let mapped = Array.from(domain.replace(IGNORED, ''), (char) => FOLDED[char] ?? char).join('');
  for (let round = 0; round < 2; round++) {
    mapped = lowercase(mapped.normalize('NFKC'));
  }
  // Case folding turns the Greek iota subscript into a full iota.
  mapped = mapped.normalize('NFD').replace(/\u0345/g, '\u03b9');
  // Ideographic full stops separate labels too. Their fullwidth and halfwidth
  // forms are already mapped to these by normalization.
  return mapped.normalize('NFC').replace(/\u3002/g, '.');
}

/** The first code point of a domain that UTS #46 does not allow, if any. */
function disallowed(domain: string): string | null {
  for (const char of domain) {
    if (char.charCodeAt(0) < 0x80) continue;
    if (DISALLOWED.test(char)) return char;
    // Such as the one dot leader or "1." as a single character.
    if (!FULL_STOPS.test(char) && /[.\u3002]/.test(char.normalize('NFKC'))) return char;
  }
  return null;
}

function isAscii(text: string): boolean {
  return /^[\x00-\x7f]*$/.test(text);
}

/** Whether every code point of a mapped label is one this mapping handles correctly. */
function isKnown(label: string): boolean {
  if (JOINERS.test(label) || CHEROKEE.test(label)) return false;
  for (const char of label) {
    if (char.charCodeAt(0) < 0x80) continue;
    if (!KNOWN.test(char)) return false;
    // Not stable under mapping: an uppercase letter that has no lowercase
    // form, or a code point normalization would change again.
    if (map(char) !== char) return false;
  }
  return true;
}

function quote(label: string): string {
  return `"${label}"`;
}

/**
 * Converts a domain to the ASCII form used in a URL, with each label that is
 * not ASCII written as `xn--` and its Punycode. `domain` has already been
 * percent-decoded.
 */
export function domainToAscii(domain: string): DomainResult {
  const ascii = isAscii(domain);
  const bad = ascii ? null : disallowed(domain);
  if (bad !== null) {
    return {
      ok: false,
      error: bad === '\ufffd' ? 'The host name holds bytes that are not UTF-8.' : `A host name cannot contain ${quote(bad)}.`,
    };
  }
  const mapped = ascii ? domain.toLowerCase() : map(domain);
  let known = !RIGHT_TO_LEFT.test(mapped) && Array.from(domain).every(normalizesReliably);

  const asciiLabels: string[] = [];
  const unicodeLabels: string[] = [];
  for (const label of mapped.split('.')) {
    if (label.startsWith('xn--')) {
      if (!isAscii(label)) {
        return { ok: false, error: `The label ${quote(label)} starts with xn-- but is not all ASCII.` };
      }
      const decoded = punycodeDecode(label.slice(4));
      if (decoded === null) {
        return { ok: false, error: `The label ${quote(label)} is not valid Punycode.` };
      }
      if (decoded === '' || isAscii(decoded)) {
        return { ok: false, error: `The label ${quote(label)} does not decode to any non-ASCII characters.` };
      }
      if (decoded.normalize('NFC') !== decoded || decoded.includes('.') || decoded.startsWith('xn--')) {
        return { ok: false, error: `The label ${quote(label)} decodes to text that is not allowed in a host.` };
      }
      if (COMBINING_MARK.test(decoded)) {
        return { ok: false, error: `The label ${quote(label)} decodes to text that starts with a combining mark.` };
      }
      const settled = Array.from(decoded).every(normalizesReliably) && map(decoded) === decoded;
      if (RIGHT_TO_LEFT.test(decoded) || !isKnown(decoded) || !settled) known = false;
      asciiLabels.push(label);
      unicodeLabels.push(decoded);
      continue;
    }
    if (COMBINING_MARK.test(label)) {
      return { ok: false, error: `The label ${quote(label)} starts with a combining mark.` };
    }
    if (!isKnown(label)) known = false;
    asciiLabels.push(isAscii(label) ? label : `xn--${punycodeEncode(label)}`);
    unicodeLabels.push(label);
  }

  const result = asciiLabels.join('.');
  if (result === '') return { ok: false, error: 'The host name is empty.' };
  return { ok: true, ascii: result, certain: ascii || known, unicode: unicodeLabels.join('.') };
}
