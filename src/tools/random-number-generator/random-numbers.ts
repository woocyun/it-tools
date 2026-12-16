import { randomBelow, type RandomBytes } from '@/crypto/random';

/** The minimum and maximum must lie from -LIMIT to LIMIT. */
export const LIMIT = 1_000_000;

export const MAX_COUNT = 1000;

/**
 * The most decimal places. At this many the widest range holds 2,000,000,000,001 numbers, which draws and prints
 * exactly as whole numbers scaled by 10^6.
 */
export const MAX_DECIMALS = 6;

export type Order = 'drawn' | 'ascending' | 'descending';

/** What goes between the numbers when the whole list is copied. */
export type Separator = 'line' | 'comma' | 'comma-space' | 'space' | 'tab';

export const SEPARATORS: Record<Separator, string> = {
  line: '\n',
  comma: ',',
  'comma-space': ', ',
  space: ' ',
  tab: '\t',
};

/** What the fields hold, as typed. */
export type Input = {
  minText: string;
  maxText: string;
  countText: string;
  decimals: number;
  repeats: boolean;
};

/** Checked settings. `min` and `max` are whole numbers; the numbers drawn run between them in steps of 10^-decimals. */
export type Settings = {
  min: number;
  max: number;
  count: number;
  decimals: number;
  repeats: boolean;
};

/** A failed check names the part of the form at fault: the range, or the options (how many and repeats). */
export type Check =
  | { ok: true; settings: Settings; size: number }
  | { ok: false; error: string; part: 'range' | 'options' };

type Read = { ok: true; value: number } | { ok: false; error: string };

const group = (value: number) => value.toLocaleString('en-US');

const plural = (count: number, noun: string) => `${group(count)} ${noun}${count === 1 ? '' : 's'}`;

/** Reads a minimum or maximum: a whole number in digits with an optional sign, the minus sign typed either way. */
export function readBound(text: string, name: 'minimum' | 'maximum'): Read {
  const trimmed = text.trim().replace(/^[−–‐]/, '-');
  if (trimmed === '') return { ok: false, error: `Enter a ${name}.` };
  if (!/^[+-]?\d+$/.test(trimmed)) {
    const subject = `The ${name}`;
    if (/^[+-]?\d{1,3}([, ]\d{3})+$/.test(trimmed)) {
      return { ok: false, error: `${subject} must be typed without thousands separators, such as 10000.` };
    }
    if (/^[+-]?(\d+[.,]\d*|[.,]\d+)$/.test(trimmed)) {
      return {
        ok: false,
        error: `${subject} must be a whole number. For numbers with decimals, set the decimal places below.`,
      };
    }
    return { ok: false, error: `${subject} must be a whole number, such as 1 or -20.` };
  }
  // `|| 0` turns -0 into 0.
  const value = Number(trimmed) || 0;
  if (Math.abs(value) > LIMIT) {
    return { ok: false, error: `The ${name} must be from ${group(-LIMIT)} to ${group(LIMIT)}.` };
  }
  return { ok: true, value };
}

/** Reads how many numbers to draw, from 1 to MAX_COUNT. */
export function readCount(text: string): Read {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'Enter how many numbers to draw.' };
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  if (!(value >= 1 && value <= MAX_COUNT)) {
    return { ok: false, error: `Draw from 1 to ${group(MAX_COUNT)} numbers at a time.` };
  }
  return { ok: true, value };
}

/** How many numbers lie from `min` to `max`, both included, in steps of 10^-decimals. */
export function rangeSize(min: number, max: number, decimals: number): number {
  return (max - min) * 10 ** decimals + 1;
}

/** The step between neighbouring numbers, as text: 1, 0.1, 0.01 and so on. */
export function stepText(decimals: number): string {
  return decimals === 0 ? '1' : `0.${'0'.repeat(decimals - 1)}1`;
}

/**
 * The note under the range: what the ends may be and, once the range is known to hold `size` numbers, how many it holds.
 * With decimal places set the ends are still whole numbers, but the numbers drawn between them are not.
 */
export function rangeNote(decimals: number, size?: number): string {
  const limits = `from ${group(-LIMIT)} to ${group(LIMIT)}`;
  const first =
    decimals === 0
      ? `Whole numbers ${limits}, both ends included.`
      : `The ends are whole numbers ${limits}. Numbers are drawn between them with ${decimals} decimal ${
          decimals === 1 ? 'place' : 'places'
        }, both ends included.`;
  if (size === undefined) return first;
  const holds = size === 1 ? '1 number' : `${group(size)} numbers`;
  const steps = decimals === 0 ? '' : ` in steps of ${stepText(decimals)}`;
  return `${first} This range holds ${holds}${steps}.`;
}

/** Checks the fields, giving the first problem found, or the settings and how many numbers the range holds. */
export function check(input: Input): Check {
  const minText = input.minText.trim();
  const maxText = input.maxText.trim();
  if (minText === '' && maxText === '') return { ok: false, error: 'Enter a minimum and a maximum.', part: 'range' };
  const min = readBound(minText, 'minimum');
  if (!min.ok) return { ...min, part: 'range' };
  const max = readBound(maxText, 'maximum');
  if (!max.ok) return { ...max, part: 'range' };
  if (min.value > max.value) return { ok: false, error: 'The minimum is above the maximum.', part: 'range' };
  const count = readCount(input.countText);
  if (!count.ok) return { ...count, part: 'options' };
  const { decimals, repeats } = input;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_DECIMALS) {
    throw new Error(`Invalid decimal places: ${decimals}`);
  }
  const size = rangeSize(min.value, max.value, decimals);
  if (!repeats && size < count.value) {
    const holds = size === 1 ? 'only 1 number' : `only ${plural(size, 'number')}`;
    const steps = decimals === 0 ? '' : ` in steps of ${stepText(decimals)}`;
    return {
      ok: false,
      error: `The range holds ${holds}${steps}, fewer than the ${group(count.value)} asked for. Allow repeats or widen the range.`,
      part: 'options',
    };
  }
  return { ok: true, settings: { min: min.value, max: max.value, count: count.value, decimals, repeats }, size };
}

/**
 * Draws `count` numbers from the range, each one equally likely, in the order drawn. Each number is returned as a whole
 * number scaled by 10^decimals, so 1.25 with two decimal places is 125; `formatNumber` prints it.
 *
 * Without repeats this is a partial Fisher-Yates shuffle of the range, kept in a map of the places swapped so far, so a
 * range of two trillion numbers costs no more than a range of a thousand.
 */
export function drawNumbers(settings: Settings, randomBytes: RandomBytes): number[] {
  const { min, max, count, decimals, repeats } = settings;
  if (!Number.isInteger(count) || count < 0) throw new Error(`Invalid count: ${count}`);
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) throw new Error(`Invalid range: ${min} to ${max}`);
  const size = rangeSize(min, max, decimals);
  if (!repeats && count > size) throw new Error(`The range holds only ${size} numbers`);
  const start = min * 10 ** decimals;
  const drawn: number[] = new Array(count);
  if (repeats) {
    for (let index = 0; index < count; index++) drawn[index] = start + randomBelow(size, randomBytes);
    return drawn;
  }
  // Place p of the shuffled range holds `swapped.get(p) ?? p`. Each pick swaps a random later place to the front.
  const swapped = new Map<number, number>();
  for (let index = 0; index < count; index++) {
    const pick = index + randomBelow(size - index, randomBytes);
    const picked = swapped.get(pick) ?? pick;
    swapped.set(pick, swapped.get(index) ?? index);
    drawn[index] = start + picked;
  }
  return drawn;
}

/** The drawn numbers in the order asked for. Never changes `drawn`. */
export function sortNumbers(drawn: readonly number[], order: Order): number[] {
  if (order === 'ascending') return [...drawn].sort((a, b) => a - b);
  if (order === 'descending') return [...drawn].sort((a, b) => b - a);
  return [...drawn];
}

/** Prints a number scaled by 10^decimals with exactly that many decimal places and a plain minus sign: -12.50. */
export function formatNumber(scaled: number, decimals: number): string {
  if (decimals === 0) return String(scaled || 0);
  const scale = 10 ** decimals;
  const magnitude = Math.abs(scaled);
  const whole = Math.floor(magnitude / scale);
  const fraction = String(magnitude % scale).padStart(decimals, '0');
  return `${scaled < 0 ? '-' : ''}${whole}.${fraction}`;
}

/** The printed numbers as one piece of text, with the chosen separator between them and none at the end. */
export function joinNumbers(texts: readonly string[], separator: Separator): string {
  return texts.join(SEPARATORS[separator]);
}
