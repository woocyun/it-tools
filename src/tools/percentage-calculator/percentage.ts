import { abs, type Decimal, divide, parseNumber, type ParseResult, powerOfTen } from '@/decimal/decimal';

/** Reads a number that may be followed by a percent sign. */
export function parsePercentage(input: string): ParseResult {
  return parseNumber(input.replace(/%\s*$/, ''));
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
