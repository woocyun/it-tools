import { abs, type Decimal, formatDecimal, powerOfTen } from '@/decimal/decimal';

/**
 * A number met while evaluating an expression.
 *
 * `exact` holds a decimal exactly, so that 0.1 + 0.2 is 0.3. Literals start out exact and stay exact through
 * + - * / % ^ with whole exponents, abs, floor, ceil, round, min, max and ! when the answer has a finite decimal
 * expansion. Everything else, such as 1/3, sqrt(2) or sin(1), is a binary floating point `float`.
 */
export type MathValue = { kind: 'exact'; value: Decimal } | { kind: 'float'; value: number };

/** Exact values with more digits than this, counting the decimal places, turn into floats. */
export const MAX_EXACT_DIGITS = 1000;

/** Significant digits shown for a value that has to be rounded for display. */
export const SHOWN_DIGITS = 15;

export function exact(value: Decimal): MathValue {
  return { kind: 'exact', value };
}

export function exactInteger(value: bigint): MathValue {
  return { kind: 'exact', value: { digits: value, scale: 0 } };
}

/** A float, kept exact when it is a whole number a float holds without error. */
export function float(value: number): MathValue {
  if (Number.isSafeInteger(value)) return exactInteger(BigInt(value));
  return { kind: 'float', value };
}

/** Drops trailing zeros after the decimal point, so that equal values look alike. */
export function normalize({ digits, scale }: Decimal): Decimal {
  while (scale > 0 && digits % 10n === 0n) {
    digits /= 10n;
    scale -= 1;
  }
  return { digits, scale };
}

function digitCount(value: bigint): number {
  return abs(value).toString().length;
}

/** An exact result, or the float nearest to it when it has grown too long to keep. */
export function settle(value: Decimal): MathValue {
  const normal = normalize(value);
  if (digitCount(normal.digits) > MAX_EXACT_DIGITS || normal.scale > MAX_EXACT_DIGITS) {
    return { kind: 'float', value: decimalToNumber(normal) };
  }
  return exact(normal);
}

export function decimalToNumber({ digits, scale }: Decimal): number {
  return Number(`${digits}e${-scale}`);
}

export function toNumber(value: MathValue): number {
  return value.kind === 'exact' ? decimalToNumber(value.value) : value.value;
}

/**
 * Reads a number as the tokenizer found it: digits with an optional point and exponent, and no separators.
 * An exponent too large to write out exactly gives a float, which may be 0 or Infinity.
 */
export function parseLiteral(text: string): MathValue {
  const match = /^(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) throw new Error(`Not a number: ${text}`);
  const [, whole = '', fraction = '', exponentText = '0'] = match;
  const exponent = Number(exponentText);
  if (Math.abs(exponent) > MAX_EXACT_DIGITS) return { kind: 'float', value: Number(text) };
  let digits = BigInt(`${whole}${fraction}` || '0');
  let scale = fraction.length - exponent;
  if (scale < 0) {
    digits *= powerOfTen(-scale);
    scale = 0;
  }
  return settle({ digits, scale });
}

/** Turns a finite float into the exact decimal of its shortest written form, such as 0.1 for 0.1. */
export function floatToDecimal(value: number): Decimal {
  const result = parseLiteral(String(Math.abs(value)).replace('+', ''));
  if (result.kind !== 'exact') return { digits: 0n, scale: 0 };
  return value < 0 ? { digits: -result.value.digits, scale: result.value.scale } : result.value;
}

/** Brings two decimals to the same scale. */
function align(a: Decimal, b: Decimal): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale);
  return [a.digits * powerOfTen(scale - a.scale), b.digits * powerOfTen(scale - b.scale), scale];
}

export function addDecimal(a: Decimal, b: Decimal): Decimal {
  const [x, y, scale] = align(a, b);
  return { digits: x + y, scale };
}

export function subtractDecimal(a: Decimal, b: Decimal): Decimal {
  const [x, y, scale] = align(a, b);
  return { digits: x - y, scale };
}

export function multiplyDecimal(a: Decimal, b: Decimal): Decimal {
  return { digits: a.digits * b.digits, scale: a.scale + b.scale };
}

/** The remainder of a truncating division: it has the sign of `a`, like JavaScript's %. */
export function remainderDecimal(a: Decimal, b: Decimal): Decimal {
  const [x, y, scale] = align(a, b);
  return { digits: x % y, scale };
}

export function compareDecimal(a: Decimal, b: Decimal): number {
  const [x, y] = align(a, b);
  return x < y ? -1 : x > y ? 1 : 0;
}

function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/**
 * Divides exactly, or returns null when the quotient has no finite decimal expansion, as for 1/3.
 * `b` must not be zero.
 */
export function divideDecimal(a: Decimal, b: Decimal): Decimal | null {
  let numerator = a.digits * powerOfTen(b.scale);
  let denominator = b.digits * powerOfTen(a.scale);
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const common = gcd(numerator, denominator) || 1n;
  numerator /= common;
  denominator /= common;
  // The quotient ends only when the denominator is made of 2s and 5s.
  let twos = 0;
  let fives = 0;
  let rest = denominator;
  while (rest % 2n === 0n) {
    rest /= 2n;
    twos += 1;
  }
  while (rest % 5n === 0n) {
    rest /= 5n;
    fives += 1;
  }
  if (rest !== 1n) return null;
  const scale = Math.max(twos, fives);
  return { digits: numerator * (powerOfTen(scale) / denominator), scale };
}

/** True when the decimal is a whole number. */
export function isWhole({ digits, scale }: Decimal): boolean {
  return digits % powerOfTen(scale) === 0n;
}

/** Rounds to `places` decimal places, half away from zero, toward minus infinity or toward plus infinity. */
export function roundDecimal(value: Decimal, places: number, mode: 'half' | 'floor' | 'ceil'): Decimal {
  if (value.scale <= places) return value;
  const unit = powerOfTen(value.scale - places);
  const magnitude = abs(value.digits);
  let kept = magnitude / unit;
  const dropped = magnitude % unit;
  const negative = value.digits < 0n;
  if (dropped !== 0n) {
    if (mode === 'half' && dropped * 2n >= unit) kept += 1n;
    if (mode === 'floor' && negative) kept += 1n;
    if (mode === 'ceil' && !negative) kept += 1n;
  }
  if (places >= 0) return { digits: negative ? -kept : kept, scale: places };
  return { digits: (negative ? -kept : kept) * powerOfTen(-places), scale: 0 };
}

/** The whole square root of a non-negative bigint, rounded down. */
export function integerSquareRoot(value: bigint): bigint {
  if (value < 2n) return value;
  // Newton's method from a power of two above the root: the steps fall toward it and stop there.
  let x = 1n << BigInt(Math.ceil(value.toString(2).length / 2));
  for (;;) {
    const next = (x + value / x) >> 1n;
    if (next >= x) return x;
    x = next;
  }
}

/** The square root of a decimal when it is itself a finite decimal, as for 2.25, else null. */
export function exactSquareRoot(value: Decimal): Decimal | null {
  if (value.digits < 0n) return null;
  let { digits, scale } = value;
  if (scale % 2 === 1) {
    digits *= 10n;
    scale += 1;
  }
  const root = integerSquareRoot(digits);
  return root * root === digits ? { digits: root, scale: scale / 2 } : null;
}

/** The power of ten of the first significant digit: 2 for 123, -3 for 0.00123. */
function leadingExponent({ digits, scale }: Decimal): number {
  return digitCount(digits) - 1 - scale;
}

/** Writes `d.ddde-x` from a decimal, with its sign, with at most `significant` digits, rounding half away from zero. */
function scientific(value: Decimal, significant: number): string {
  let text = abs(value.digits).toString();
  let exponent = text.length - 1 - value.scale;
  if (text.length > significant) {
    const rounded = roundDecimal({ digits: BigInt(text), scale: text.length - significant }, 0, 'half');
    text = rounded.digits.toString();
    if (text.length > significant) {
      text = text.slice(0, significant);
      exponent += 1;
    }
  }
  text = text.replace(/0+$/, '') || '0';
  const mantissa = text.length > 1 ? `${text[0]}.${text.slice(1)}` : text;
  return `${value.digits < 0n ? '-' : ''}${mantissa}e${exponent}`;
}

/** Writes a float as JavaScript does, with no `+` in the exponent: 1e21, 1.5e-7. */
function writeFloat(value: number): string {
  if (Number.isNaN(value)) return 'NaN';
  return String(value).replace('e+', 'e');
}

export type Formatted = {
  /** The value as shown: exact, or rounded to 15 significant digits. */
  shown: string;
  /** The whole value, to copy. Exact values keep every digit; floats are written as JavaScript writes them. */
  full: string;
};

/**
 * Formats a value for display and for copying.
 *
 * Exact values are written out in full while they are short and not tiny, and in scientific notation otherwise:
 * shown with 15 significant digits, copied with all of them.
 * Floats are shown rounded to 15 significant digits, which hides the error of binary floating point, as in
 * 0.30000000000000004, and copied in full.
 */
export function formatValue(value: MathValue): Formatted {
  if (value.kind === 'float') {
    const shown = Number.isFinite(value.value)
      ? writeFloat(Number(value.value.toPrecision(SHOWN_DIGITS)))
      : writeFloat(value.value);
    return { shown, full: writeFloat(value.value) };
  }
  const decimal = normalize(value.value);
  if (decimal.digits === 0n) return { shown: '0', full: '0' };
  const exponent = leadingExponent(decimal);
  const plain = formatDecimal(decimal);
  const full = exponent <= -7 ? scientific(decimal, Infinity) : plain;
  // Whole numbers are written out while they fit on a line; fractions while they are neither huge nor tiny.
  const readable = plain.length <= 40 && exponent > -7 && (exponent < 21 || decimal.scale === 0);
  const shown = readable ? plain : scientific(decimal, SHOWN_DIGITS);
  return { shown, full };
}
