export const MIN_VALUE = 1;
export const MAX_VALUE = 3999;

/** Every symbol and subtractive pair, from largest to smallest. */
const TOKENS: readonly (readonly [number, string])[] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

const SYMBOL_VALUES: Readonly<Record<string, number>> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

/**
 * A numeral in the standard form, or in the older additive form that repeats a
 * symbol four times where the standard form subtracts: IIII for IV, as on
 * clock faces, or XXXX for XL.
 */
const NUMERAL = /^M{0,3}(CM|CD|D?C{0,4})(XC|XL|L?X{0,4})(IX|IV|V?I{0,4})$/;

const LARGEST = `${MAX_VALUE.toLocaleString('en-US')} (MMMCMXCIX)`;

function assertInRange(value: number): void {
  if (!Number.isInteger(value) || value < MIN_VALUE || value > MAX_VALUE) {
    throw new RangeError(`The number must be a whole number from ${MIN_VALUE} to ${MAX_VALUE}.`);
  }
}

/** Writes a whole number from 1 to 3999 as a Roman numeral in the standard form. */
export function toRoman(value: number): string {
  assertInRange(value);
  let rest = value;
  let roman = '';
  for (const [amount, symbols] of TOKENS) {
    while (rest >= amount) {
      roman += symbols;
      rest -= amount;
    }
  }
  return roman;
}

export type RomanPart = { roman: string; value: number };

/**
 * The numeral split by decimal place, largest first: 1994 is M (1000),
 * CM (900), XC (90) and IV (4). A place whose digit is zero is left out.
 */
export function romanParts(value: number): RomanPart[] {
  assertInRange(value);
  const parts: RomanPart[] = [];
  for (const place of [1000, 100, 10, 1]) {
    const amount = (Math.floor(value / place) % 10) * place;
    if (amount > 0) parts.push({ roman: toRoman(amount), value: amount });
  }
  return parts;
}

export type Conversion =
  | { ok: true; from: 'number'; value: number; roman: string }
  /**
   * `written` is the numeral as typed, in uppercase without spaces. It differs
   * from `roman`, the standard form, when the additive form was typed.
   */
  | { ok: true; from: 'roman'; value: number; roman: string; written: string }
  | { ok: false; error: string };

function fromNumber(text: string): Conversion {
  if (/^[-−]\d/.test(text)) return { ok: false, error: 'Roman numerals have no negative numbers.' };
  if (!/^\d+$/.test(text)) {
    return { ok: false, error: 'Enter a whole number using digits only, or a Roman numeral using letters only.' };
  }
  const digits = text.replace(/^0+/, '');
  if (digits === '') return { ok: false, error: 'Roman numerals have no zero.' };
  if (digits.length > 4 || Number(digits) > MAX_VALUE) {
    return { ok: false, error: `The largest number these symbols can write is ${LARGEST}.` };
  }
  const value = Number(digits);
  return { ok: true, from: 'number', value, roman: toRoman(value) };
}

function fromRoman(text: string): Conversion {
  let written = '';
  // Stepping by code point keeps a character outside the basic plane, such as
  // an emoji, whole in the error message.
  for (const char of text) {
    // Only ASCII letters count. `toUpperCase` alone would also turn the
    // dotless ı into I.
    const symbol = /^[a-z]$/i.test(char) ? char.toUpperCase() : char;
    if (SYMBOL_VALUES[symbol] === undefined) {
      return { ok: false, error: `"${char}" is not a Roman numeral symbol. The symbols are I, V, X, L, C, D and M.` };
    }
    written += symbol;
  }

  if (!NUMERAL.test(written)) {
    if (/^M{4}/.test(written)) {
      return { ok: false, error: `The largest numeral these symbols can write is ${LARGEST}.` };
    }
    return {
      ok: false,
      error: `${written} is not a Roman numeral. Symbols run from largest to smallest, and a smaller one comes first only in IV, IX, XL, XC, CD and CM.`,
    };
  }

  let value = 0;
  for (let index = 0; index < written.length; index++) {
    const current = SYMBOL_VALUES[written[index]];
    const next = SYMBOL_VALUES[written[index + 1]] ?? 0;
    value += current < next ? -current : current;
  }
  return { ok: true, from: 'roman', value, roman: toRoman(value), written };
}

/**
 * Converts in whichever direction the input calls for: a whole number from 1
 * to 3999 becomes a Roman numeral, and a Roman numeral becomes a number.
 *
 * Input with a digit in it is read as a number, anything else as a numeral.
 * Numerals may be in either case. Spaces and line breaks are ignored.
 */
export function convert(input: string): Conversion {
  const text = input.replace(/\s/g, '');
  if (text === '') return { ok: false, error: 'Enter a number or a Roman numeral.' };
  return /\d/.test(text) ? fromNumber(text) : fromRoman(text);
}
