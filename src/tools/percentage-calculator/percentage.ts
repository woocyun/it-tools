/**
 * A decimal number held exactly, as `digits / 10^scale`: 12.5 is 125 with a
 * scale of 1. Working on whole numbers keeps out the errors of binary floating
 * point, where 0.1 + 0.2 is 0.30000000000000004.
 */
export type Decimal = { digits: bigint; scale: number };

/** `value` is null while there is no number to read yet: no input, or only a sign or a separator. */
export type ParseResult = { ok: true; value: Decimal | null } | { ok: false; error: string };

/** Decimal places kept when a division does not come out even. */
const DIVISION_PLACES = 10;

function powerOfTen(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

function abs(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/**
 * Reads a decimal number of any size.
 *
 * The decimal separator may be a point or a comma, whichever the keyboard
 * offers, so thousands separators cannot be accepted: "1,000" is 1. Spaces are
 * ignored. A plus or minus sign may come first, and digits may be missing on
 * one side of the separator, as in "5." and ".5".
 */
export function parseNumber(input: string): ParseResult {
  // U+2212 is the typographic minus sign, which pasted text may contain.
  let text = input.replace(/\s/g, '').replace(/\u2212/g, '-');

  const negative = text.startsWith('-');
  if (negative || text.startsWith('+')) text = text.slice(1);

  let digits = '';
  let scale: number | null = null;
  // Stepping by code point keeps a character outside the basic plane, such as
  // an emoji, whole in the error message.
  for (const char of text) {
    if (char >= '0' && char <= '9') {
      digits += char;
      if (scale !== null) scale += 1;
    } else if (char === '.' || char === ',') {
      if (scale !== null) {
        return { ok: false, error: 'Use one decimal separator and no thousands separators.' };
      }
      scale = 0;
    } else if (char === '-') {
      return { ok: false, error: 'The minus sign must come first.' };
    } else {
      return { ok: false, error: `"${char}" cannot be part of a number.` };
    }
  }
  if (digits === '') return { ok: true, value: null };

  const value = BigInt(digits);
  return { ok: true, value: { digits: negative ? -value : value, scale: scale ?? 0 } };
}

/** Reads a number that may be followed by a percent sign. */
export function parsePercentage(input: string): ParseResult {
  return parseNumber(input.replace(/%\s*$/, ''));
}

/**
 * Writes a number in plain decimal notation, with a point, no thousands
 * separators and no trailing zeros.
 */
export function formatDecimal({ digits, scale }: Decimal): string {
  const text = abs(digits).toString().padStart(scale + 1, '0');
  const whole = text.slice(0, text.length - scale);
  const fraction = text.slice(text.length - scale).replace(/0+$/, '');
  return (digits < 0n ? '-' : '') + whole + (fraction ? `.${fraction}` : '');
}

/**
 * Divides two whole numbers, rounding half away from zero.
 *
 * The quotient has 10 decimal places. Below 1 they are counted from the first
 * digit that is not zero, so that a tiny quotient is not rounded to nothing.
 */
function divide(numerator: bigint, denominator: bigint): Decimal {
  const n = abs(numerator);
  const d = abs(denominator);

  let leadingZeros = 0;
  if (n !== 0n) {
    while (n * powerOfTen(leadingZeros + 1) < d) leadingZeros += 1;
  }

  const scale = DIVISION_PLACES + leadingZeros;
  const rounded = (2n * n * powerOfTen(scale) + d) / (2n * d);
  return { digits: numerator < 0n === denominator < 0n ? rounded : -rounded, scale };
}

/** What is `percentage`% of `number`? The answer is exact. */
export function percentageOf(percentage: Decimal, number: Decimal): Decimal {
  return { digits: percentage.digits * number.digits, scale: percentage.scale + number.scale + 2 };
}

/** `part` is what percent of `whole`? Null when `whole` is 0, as there is no answer. */
export function asPercentage(part: Decimal, whole: Decimal): Decimal | null {
  if (whole.digits === 0n) return null;
  return divide(part.digits * powerOfTen(whole.scale + 2), whole.digits * powerOfTen(part.scale));
}

/**
 * The change from one number to another, as a percentage of the first. Null when
 * the first is 0, as there is no answer.
 *
 * The change is measured against the size of the first number, without its sign,
 * so going up is always positive: from -50 to -25 is an increase of 50%.
 */
export function percentageChange(from: Decimal, to: Decimal): Decimal | null {
  const scale = Math.max(from.scale, to.scale);
  const start = from.digits * powerOfTen(scale - from.scale);
  const end = to.digits * powerOfTen(scale - to.scale);
  return asPercentage({ digits: end - start, scale }, { digits: abs(start), scale });
}
