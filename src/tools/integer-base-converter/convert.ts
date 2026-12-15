export const MIN_BASE = 2;
export const MAX_BASE = 36;

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/** The prefix that marks a base in source code. Only these three bases have one. */
const PREFIXES: Readonly<Record<number, string>> = { 2: '0b', 8: '0o', 16: '0x' };

export type ParseResult = { ok: true; value: bigint } | { ok: false; error: string };

function assertBase(base: number): void {
  if (!Number.isInteger(base) || base < MIN_BASE || base > MAX_BASE) {
    throw new RangeError(`The base must be a whole number from ${MIN_BASE} to ${MAX_BASE}.`);
  }
}

/** The digits a base uses, in words: "0 and 1", "0 to 7", "0 to 9 and a to f". */
export function digitRange(base: number): string {
  assertBase(base);
  const last = DIGITS[base - 1];
  if (base === 2) return '0 and 1';
  if (base <= 10) return `0 to ${last}`;
  if (base === 11) return '0 to 9 and a';
  return `0 to 9 and a to ${last}`;
}

/** The value of an ASCII digit or letter, or -1 for any other character. */
function digitValue(char: string): number {
  if (char.length !== 1) return -1;
  const code = char.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48; // 0 to 9
  if (code >= 97 && code <= 122) return code - 87; // a to z
  if (code >= 65 && code <= 90) return code - 55; // A to Z
  return -1;
}

/**
 * Reads a whole number written in `base`, at any size.
 *
 * Letters stand for the digits above 9 and may be in either case. A minus sign
 * may come first. Spaces, line breaks and underscores are digit separators and
 * are ignored wherever they appear.
 *
 * A `0b`, `0o` or `0x` prefix is accepted only when it names the base being
 * read: `0x` in base 16, `0o` in base 8, `0b` in base 2. In those bases the
 * prefix letter is not a digit, so nothing else could be meant. In any other
 * base the letter is read as a digit if the base has it (`0b1` is 177 in
 * base 16) and is an error if not.
 */
export function parseInteger(input: string, base: number): ParseResult {
  assertBase(base);
  let text = input.replace(/[\s_]/g, '');
  if (text === '') return { ok: false, error: 'Enter a number.' };

  const negative = text.startsWith('-');
  if (negative) text = text.slice(1);

  const prefix = PREFIXES[base];
  const prefixed = prefix !== undefined && text.slice(0, prefix.length).toLowerCase() === prefix;
  if (prefixed) text = text.slice(prefix.length);

  if (text === '') {
    return { ok: false, error: `Enter digits after ${prefixed ? prefix : 'the minus sign'}.` };
  }

  const bigBase = BigInt(base);
  let value = 0n;
  // Stepping by code point keeps a character outside the basic plane, such as
  // an emoji, whole in the error message.
  for (const char of text) {
    const digit = digitValue(char);
    if (digit === -1 || digit >= base) {
      if (char === '-') return { ok: false, error: 'The minus sign must come first.' };
      return { ok: false, error: `"${char}" is not a digit in base ${base}, which uses ${digitRange(base)}.` };
    }
    value = value * bigBase + BigInt(digit);
  }
  return { ok: true, value: negative ? -value : value };
}

/**
 * Writes a whole number in `base`, with lowercase letters for the digits above
 * 9. A negative number is written with a minus sign, not in two's complement.
 */
export function formatInteger(value: bigint, base: number): string {
  assertBase(base);
  return value.toString(base);
}
