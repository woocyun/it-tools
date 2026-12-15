import {
  civilFromDays,
  daysFromCivil,
  fieldsError,
  MAX_YEAR,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MS_PER_SECOND,
  msFromFields,
  pad,
} from '@/date/calendar';
import { formatClock, formatDuration, formatNearby } from '@/date/format';
import { fromZoned, type TimeZone, toZoned } from '@/date/zone';
import { type Decimal, formatDecimal, parseNumber, powerOfTen } from '@/decimal/decimal';

// Units

export type WorkUnit = 'items' | 'percent' | 'B' | 'KB' | 'MB' | 'GB' | 'TB';

/** How many bytes make a kilobyte: 1000 as disk makers and network speeds count, 1024 as many systems do. */
export type ByteBase = 1000 | 1024;

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

export const WORK_UNITS: readonly { value: WorkUnit; label: string }[] = [
  { value: 'items', label: 'Items' },
  { value: 'percent', label: 'Percent' },
  { value: 'B', label: 'Bytes' },
  { value: 'KB', label: 'Kilobytes' },
  { value: 'MB', label: 'Megabytes' },
  { value: 'GB', label: 'Gigabytes' },
  { value: 'TB', label: 'Terabytes' },
];

export function isByteUnit(unit: WorkUnit): boolean {
  return unit !== 'items' && unit !== 'percent';
}

/** The symbol of a byte unit: `KB` counted in thousands, `KiB` in 1024s. */
export function byteSymbol(unit: WorkUnit, base: ByteBase): string {
  if (unit === 'B' || base === 1000) return unit;
  return `${unit[0]}iB`;
}

/** How a unit is written after an amount: `items`, `%` or a byte symbol. */
export function unitSymbol(unit: WorkUnit, base: ByteBase): string {
  if (unit === 'items') return 'items';
  if (unit === 'percent') return '%';
  return byteSymbol(unit, base);
}

function bytesIn(unit: WorkUnit, base: ByteBase): number {
  return base ** BYTE_UNITS.indexOf(unit as (typeof BYTE_UNITS)[number]);
}

export type RatePeriod = 'second' | 'minute' | 'hour';

const PERIOD_MS: Record<RatePeriod, number> = { second: MS_PER_SECOND, minute: MS_PER_MINUTE, hour: MS_PER_HOUR };

// Numbers

/** A number with up to 3 significant digits below 100 and none after the point above: `0.0123`, `12.5`, `4096`. */
export function formatAmount(value: number): string {
  const size = Math.abs(value);
  if (size >= 1e15) return value.toPrecision(3).replace('e+', 'e');
  if (size >= 100) return String(Math.round(value));
  return String(Number(value.toPrecision(3)));
}

function toNumber(value: Decimal): number {
  return Number(formatDecimal(value));
}

/** `a - b`, exactly. */
function subtract(a: Decimal, b: Decimal): Decimal {
  const scale = Math.max(a.scale, b.scale);
  return { digits: a.digits * powerOfTen(scale - a.scale) - b.digits * powerOfTen(scale - b.scale), scale };
}

/** -1, 0 or 1 as `a` is less than, equal to or more than `b`. */
function compare(a: Decimal, b: Decimal): number {
  const difference = subtract(a, b).digits;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** `done / total`, in tenths of a percent, rounded down so that the job shows 100% only once it is finished. */
function permille(done: Decimal, total: Decimal): number {
  const value = (done.digits * powerOfTen(total.scale) * 1000n) / (total.digits * powerOfTen(done.scale));
  return Number(value);
}

// Reading input

export type Reading<T> =
  | { state: 'empty' }
  | { state: 'incomplete'; hint: string }
  | { state: 'invalid'; error: string }
  | { state: 'valid'; value: T; note?: string };

/** Reads an amount of work or a rate: a number of any size, with a point or a comma. */
export function readAmount(text: string, name: string): Reading<Decimal> {
  const result = parseNumber(text);
  if (!result.ok) return { state: 'invalid', error: result.error };
  if (result.value === null) {
    return text.trim() === '' ? { state: 'empty' } : { state: 'incomplete', hint: `Finish typing the ${name}.` };
  }
  if (result.value.digits < 0n) return { state: 'invalid', error: `The ${name} cannot be negative.` };
  return { state: 'valid', value: result.value };
}

const DURATION_UNITS: readonly { names: readonly string[]; ms: number }[] = [
  { names: ['d', 'day', 'days'], ms: MS_PER_DAY },
  { names: ['h', 'hr', 'hrs', 'hour', 'hours'], ms: MS_PER_HOUR },
  { names: ['m', 'min', 'mins', 'minute', 'minutes'], ms: MS_PER_MINUTE },
  { names: ['s', 'sec', 'secs', 'second', 'seconds'], ms: MS_PER_SECOND },
];

const DURATION_EXAMPLE = 'Write it as h:mm, h:mm:ss or with units, such as 1 h 30 min or 90 s.';

/**
 * Reads a length of time: `1:30` (hours and minutes), `1:30:15`, or numbers with units such as `2h 5m`, `90 s` or
 * `1.5 hours`.
 */
export function readDuration(text: string): Reading<number> {
  const input = text.trim().toLowerCase();
  if (input === '') return { state: 'empty' };
  if (/^[-\u2212]/.test(input)) return { state: 'invalid', error: 'A duration cannot be negative.' };

  if (/^\d*(:\d*)*$/.test(input)) {
    const colon = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(input);
    if (!colon) {
      if (/^\d+(:\d{0,2}){0,2}$/.test(input)) {
        return {
          state: 'incomplete',
          hint: input.includes(':') ? 'Give the minutes, and seconds if any, as two digits each.' : DURATION_EXAMPLE,
        };
      }
      return { state: 'invalid', error: DURATION_EXAMPLE };
    }
    const [, hours, minutes, seconds = '0'] = colon;
    if (Number(minutes) > 59 || Number(seconds) > 59) {
      return { state: 'invalid', error: 'Minutes and seconds go up to 59.' };
    }
    return {
      state: 'valid',
      value: Number(hours) * MS_PER_HOUR + Number(minutes) * MS_PER_MINUTE + Number(seconds) * MS_PER_SECOND,
    };
  }

  const token = /\s*(\d+[.,]?\d*|[.,]\d+)\s*([a-z]*)/y;
  let total = 0;
  const seen = new Set<number>();
  while (token.lastIndex < input.length) {
    const match = token.exec(input);
    if (!match) return { state: 'invalid', error: DURATION_EXAMPLE };
    const [, number, name] = match;
    const last = token.lastIndex === input.length;
    const unit = DURATION_UNITS.find((candidate) => candidate.names.includes(name));
    if (!unit) {
      const started = name !== '' && DURATION_UNITS.some((candidate) => candidate.names.some((n) => n.startsWith(name)));
      if (last && (name === '' || started)) return { state: 'incomplete', hint: 'Add a unit: d, h, min or s.' };
      return { state: 'invalid', error: name ? `"${name}" is not a unit of time. Use d, h, min or s.` : DURATION_EXAMPLE };
    }
    if (seen.has(unit.ms)) return { state: 'invalid', error: 'Give each unit of time once.' };
    seen.add(unit.ms);
    const parsed = parseNumber(number);
    if (!parsed.ok || !parsed.value) return { state: 'invalid', error: DURATION_EXAMPLE };
    total += toNumber(parsed.value) * unit.ms;
  }
  return { state: 'valid', value: Math.round(total) };
}

const START_EXAMPLE = 'Write the start as 14:05, 14:05:30 or 2024-03-10 14:05.';

/** Text that may still become a start time once more is typed. */
const START_PREFIX = /^(\d{0,4}|\d{4}-\d{0,2}|\d{4}-\d{1,2}-\d{0,2}|\d{4}-\d{1,2}-\d{1,2}[ t]*)?(\d{1,2}(:\d{0,2}(:\d{0,2})?)?)?$/;
const START = /^(?:(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+|t))?(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Reads when a job started, in the zone: a time of day, taken as its last occurrence at or before `now` (today, or
 * yesterday if that time has not come yet today), or a date and time.
 */
export function readStartTime(text: string, now: number, zone: TimeZone): Reading<number> {
  const input = text.trim().toLowerCase();
  if (input === '') return { state: 'empty' };
  const match = START.exec(input);
  if (!match) {
    return START_PREFIX.test(input)
      ? { state: 'incomplete', hint: START_EXAMPLE }
      : { state: 'invalid', error: START_EXAMPLE };
  }
  const [, year, month, day, hour, minute, second = '0'] = match;
  const time = { hour: Number(hour), minute: Number(minute), second: Number(second), millisecond: 0 };
  if (time.hour > 23 || time.minute > 59 || time.second > 59) {
    return { state: 'invalid', error: 'Use a 24-hour time, with hours up to 23 and minutes and seconds up to 59.' };
  }

  const notes: string[] = [];
  let date: { year: number; month: number; day: number };
  if (year) {
    date = { year: Number(year), month: Number(month), day: Number(day) };
    const error = fieldsError({ ...date, ...time });
    if (error) return { state: 'invalid', error };
  } else {
    const today = toZoned(now, zone);
    date = { year: today.year, month: today.month, day: today.day };
    const todayStart = fromZoned(msFromFields({ ...date, ...time }), zone).ms;
    if (todayStart > now) {
      date = civilFromDays(daysFromCivil(date.year, date.month, date.day) - 1);
      notes.push('That time has not come yet today, so it is taken as yesterday.');
    }
  }

  const { ms, adjustment } = fromZoned(msFromFields({ ...date, ...time }), zone);
  if (adjustment === 'skipped') {
    notes.push('The clocks skipped that time, so it is read with the offset from before the change.');
  } else if (adjustment === 'repeated') {
    notes.push('The clocks showed that time twice, so the first is taken.');
  }
  return { state: 'valid', value: ms, note: notes.join(' ') || undefined };
}

/** A start time as `readStartTime` reads it back: `14:05:09` today in the zone, with the date on other days. */
export function formatStartInput(ms: number, now: number, zone: TimeZone): string {
  const fields = toZoned(ms, zone);
  const today = toZoned(now, zone);
  const clock = formatClock(fields);
  const sameDay = fields.year === today.year && fields.month === today.month && fields.day === today.day;
  return sameDay ? clock : `${pad(fields.year, 4)}-${pad(fields.month)}-${pad(fields.day)} ${clock}`;
}

/** A duration as `readDuration` reads it back: `h:mm:ss`, in whole seconds. */
export function formatElapsedInput(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

// The estimate

export type Work = { total: Decimal; done: Decimal; unit: WorkUnit; base: ByteBase };

export type Timing =
  /** The job started at an instant. */
  | { kind: 'start'; startMs: number }
  /** The job had been running for `elapsedMs` at the instant `measuredAt`, so it started at the difference. */
  | { kind: 'elapsed'; elapsedMs: number; measuredAt: number }
  /** The job goes at a known rate, an amount of the work's unit per period. */
  | { kind: 'rate'; amount: Decimal; period: RatePeriod };

export type Estimate =
  | { state: 'invalid'; error: string }
  | {
      state: 'estimated';
      /** Done, in tenths of a percent, from 0 to 1000. */
      permille: number;
      percent: string;
      rate: string | null;
      remainingMs: number | null;
      remaining: string | null;
      finishMs: number | null;
      finish: string | null;
      /** Why some results are missing, or something to know about them. */
      message: string | null;
    };

/** How a rate in units per millisecond reads, in the period that gives it a number of at least 1 where possible. */
export function describeRate(perMs: number, unit: WorkUnit, base: ByteBase): string {
  if (isByteUnit(unit)) {
    let bytes = perMs * MS_PER_SECOND * bytesIn(unit, base);
    let index = 0;
    while (index < BYTE_UNITS.length - 1 && Math.abs(bytes) >= base) {
      bytes /= base;
      index += 1;
    }
    return `${formatAmount(bytes)} ${byteSymbol(BYTE_UNITS[index], base)}/s`;
  }
  const periods: RatePeriod[] = ['second', 'minute', 'hour'];
  const period = periods.find((candidate) => perMs * PERIOD_MS[candidate] >= 1) ?? 'hour';
  const amount = formatAmount(perMs * PERIOD_MS[period]);
  return unit === 'percent' ? `${amount}% per ${period}` : `${amount} items per ${period}`;
}

const TOO_LARGE = 'The numbers are too large to work with.';

function percentText(value: number): string {
  return `${Math.floor(value / 10)}${value % 10 ? `.${value % 10}` : ''}%`;
}

/**
 * Estimates when a job finishes, assuming it keeps going at the rate it has averaged since the start, or at the rate
 * given. The amount done is taken as the amount at `now`.
 */
export function estimate(work: Work, timing: Timing, now: number, zone: TimeZone): Estimate {
  const { total, done, unit, base } = work;
  if (total.digits <= 0n) return { state: 'invalid', error: 'The total must be more than 0.' };
  if (done.digits < 0n) return { state: 'invalid', error: 'The amount done cannot be negative.' };
  if (!Number.isFinite(toNumber(total))) return { state: 'invalid', error: TOO_LARGE };
  const order = compare(done, total);
  if (order > 0) return { state: 'invalid', error: 'More is done than the total. Check both amounts.' };

  const share = permille(done, total);
  const progress = {
    state: 'estimated' as const,
    permille: share,
    percent: percentText(share),
    rate: null,
    remainingMs: null,
    remaining: null,
    finishMs: null,
    finish: null,
  };

  let perMs: number;
  if (timing.kind === 'rate') {
    if (timing.amount.digits < 0n) return { state: 'invalid', error: 'The rate cannot be negative.' };
    perMs = toNumber(timing.amount) / PERIOD_MS[timing.period];
  } else {
    if (timing.kind === 'elapsed' && timing.elapsedMs <= 0) {
      return { ...progress, message: 'No time has passed yet, so there is no rate to estimate from.' };
    }
    const startMs = timing.kind === 'start' ? timing.startMs : timing.measuredAt - timing.elapsedMs;
    const elapsed = now - startMs;
    if (elapsed < 0) return { state: 'invalid', error: 'The start time is in the future.' };
    if (elapsed === 0) return { ...progress, message: 'No time has passed yet, so there is no rate to estimate from.' };
    if (done.digits === 0n) {
      return { ...progress, message: 'Nothing is done yet, so there is no rate to estimate from.' };
    }
    perMs = toNumber(done) / elapsed;
  }

  const rate = describeRate(perMs, unit, base);
  if (order === 0) {
    return { ...progress, rate, remainingMs: 0, remaining: '0 s', message: 'The job is finished.' };
  }
  if (perMs === 0) return { ...progress, rate, message: 'At a rate of 0, the job never finishes.' };
  if (!Number.isFinite(perMs)) return { state: 'invalid', error: TOO_LARGE };

  // Whole milliseconds, so that floating-point noise does not round a duration up to the next second, and at least 1
  // while some work is left.
  const remainingMs = Math.max(1, Math.round(toNumber(subtract(total, done)) / perMs));
  const finishMs = now + remainingMs;
  const finish = Number.isFinite(finishMs) ? formatNearby(finishMs, now, zone) : null;
  const sameOffset = finish !== null && zone.offsetAt(finishMs) === zone.offsetAt(now);
  return {
    ...progress,
    rate,
    remainingMs,
    remaining: formatDuration(remainingMs),
    finishMs: finish === null ? null : finishMs,
    finish,
    message:
      finish === null
        ? `The job would finish after the year ${MAX_YEAR}.`
        : sameOffset
          ? null
          : 'The clocks change before then; the finish time allows for it.',
  };
}
