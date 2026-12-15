import { type Decimal, divide, powerOfTen } from '@/decimal/decimal';

export type ScaleId =
  | 'celsius'
  | 'fahrenheit'
  | 'kelvin'
  | 'rankine'
  | 'delisle'
  | 'newton'
  | 'reaumur'
  | 'romer';

export type Scale = {
  id: ScaleId;
  name: string;
  /** The unit written after a temperature. */
  symbol: string;
  /** Absolute zero on this scale. */
  absoluteZero: Decimal;
  /**
   * How far the scale moves when the temperature rises by one kelvin, as a
   * fraction. Negative on a scale that counts down as it gets warmer.
   */
  perKelvin: { numerator: bigint; denominator: bigint };
};

/** Every scale is a straight line from absolute zero, so two exact numbers define it. */
export const scales: readonly Scale[] = [
  {
    id: 'celsius',
    name: 'Celsius',
    symbol: '°C',
    absoluteZero: { digits: -27315n, scale: 2 },
    perKelvin: { numerator: 1n, denominator: 1n },
  },
  {
    id: 'fahrenheit',
    name: 'Fahrenheit',
    symbol: '°F',
    absoluteZero: { digits: -45967n, scale: 2 },
    perKelvin: { numerator: 9n, denominator: 5n },
  },
  {
    id: 'kelvin',
    name: 'Kelvin',
    symbol: 'K',
    absoluteZero: { digits: 0n, scale: 0 },
    perKelvin: { numerator: 1n, denominator: 1n },
  },
  {
    id: 'rankine',
    name: 'Rankine',
    symbol: '°R',
    absoluteZero: { digits: 0n, scale: 0 },
    perKelvin: { numerator: 9n, denominator: 5n },
  },
  {
    // Water boils at 0 and freezes at 150.
    id: 'delisle',
    name: 'Delisle',
    symbol: '°De',
    absoluteZero: { digits: 559725n, scale: 3 },
    perKelvin: { numerator: -3n, denominator: 2n },
  },
  {
    // Water freezes at 0 and boils at 33.
    id: 'newton',
    name: 'Newton',
    symbol: '°N',
    absoluteZero: { digits: -901395n, scale: 4 },
    perKelvin: { numerator: 33n, denominator: 100n },
  },
  {
    // Water freezes at 0 and boils at 80.
    id: 'reaumur',
    name: 'Réaumur',
    symbol: '°Ré',
    absoluteZero: { digits: -21852n, scale: 2 },
    perKelvin: { numerator: 4n, denominator: 5n },
  },
  {
    // Water freezes at 7.5 and boils at 60.
    id: 'romer',
    name: 'Rømer',
    symbol: '°Rø',
    absoluteZero: { digits: -13590375n, scale: 5 },
    perKelvin: { numerator: 21n, denominator: 40n },
  },
];

export function getScale(id: ScaleId): Scale {
  return scales.find((scale) => scale.id === id)!;
}

/** `a - b`, exactly. */
function subtract(a: Decimal, b: Decimal): Decimal {
  const scale = Math.max(a.scale, b.scale);
  return {
    digits: a.digits * powerOfTen(scale - a.scale) - b.digits * powerOfTen(scale - b.scale),
    scale,
  };
}

/** Whether a temperature is colder than absolute zero, so that it cannot exist. */
export function isBelowAbsoluteZero(value: Decimal, scale: Scale): boolean {
  const { digits } = subtract(value, scale.absoluteZero);
  return scale.perKelvin.numerator > 0n ? digits < 0n : digits > 0n;
}

/**
 * Converts a temperature from one scale to another.
 *
 * The answer is worked out as a single fraction and rounded once, at the end,
 * to 10 decimal places (see `divide`).
 */
export function convert(value: Decimal, from: Scale, to: Scale): Decimal {
  const distance = subtract(value, from.absoluteZero);

  // The distance from absolute zero on the target scale is `numerator / denominator`.
  const numerator = distance.digits * from.perKelvin.denominator * to.perKelvin.numerator;
  const denominator = powerOfTen(distance.scale) * from.perKelvin.numerator * to.perKelvin.denominator;

  const zero = to.absoluteZero;
  return divide(
    zero.digits * denominator + numerator * powerOfTen(zero.scale),
    denominator * powerOfTen(zero.scale),
  );
}
