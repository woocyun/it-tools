import {
  type DateTimeFields,
  daysFromCivil,
  fieldsFromMs,
  isoWeekday,
  MAX_MS,
  MONTH_NAMES,
  MS_PER_SECOND,
  pad,
  WEEKDAY_NAMES,
} from './calendar';
import { formatOffset, type TimeZone, toZoned } from './zone';

function isoDate({ year, month, day }: DateTimeFields): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** `14:05:09`. */
export function formatClock({ hour, minute, second }: DateTimeFields): string {
  return `${pad(hour)}:${pad(minute)}:${pad(second)}`;
}

function isoTime(fields: DateTimeFields): string {
  return `${formatClock(fields)}${fields.millisecond ? `.${pad(fields.millisecond, 3)}` : ''}`;
}

/** Writes a whole number with commas between groups of three digits: `2,023`. */
export function groupDigits(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** `2024-03-10T14:05:09Z`, with milliseconds when there are any. */
export function formatIsoUtc(ms: number): string {
  const fields = fieldsFromMs(ms);
  return `${isoDate(fields)}T${isoTime(fields)}Z`;
}

/** `2024-03-10T15:05:09+01:00`: the local date and time, with the zone's offset at that moment. */
export function formatIsoLocal(ms: number, zone: TimeZone): string {
  const fields = toZoned(ms, zone);
  return `${isoDate(fields)}T${isoTime(fields)}${formatOffset(fields.offset)}`;
}

/** `Sunday 10 March 2024, 15:05:09` in the zone, followed by `UTC` when the zone is UTC. */
export function formatReadable(ms: number, zone: TimeZone | 'utc'): string {
  const fields = zone === 'utc' ? fieldsFromMs(ms) : toZoned(ms, zone);
  const weekday = WEEKDAY_NAMES[isoWeekday(fields.year, fields.month, fields.day) - 1];
  const date = `${weekday} ${fields.day} ${MONTH_NAMES[fields.month - 1]} ${pad(fields.year, 4)}`;
  return `${date}, ${formatClock(fields)}${zone === 'utc' ? ' UTC' : ''}`;
}

const RELATIVE_UNITS = [
  { name: 'minute', seconds: 60, below: 60 },
  { name: 'hour', seconds: 3600, below: 24 },
  { name: 'day', seconds: 86400, below: 30 },
  { name: 'month', seconds: 86400 * 30.436875, below: 12 },
  { name: 'year', seconds: 86400 * 365.2425, below: Infinity },
] as const;

/** How far an instant is from now, in its largest whole unit: `in 3 days`, `5 minutes ago`, `now`. */
export function formatRelative(ms: number, now: number): string {
  const seconds = (ms - now) / MS_PER_SECOND;
  let amount = Math.round(Math.abs(seconds));
  if (amount === 0) return 'now';
  let unit = 'second';
  if (amount >= 60) {
    for (const candidate of RELATIVE_UNITS) {
      unit = candidate.name;
      amount = Math.round(Math.abs(seconds) / candidate.seconds);
      if (amount < candidate.below) break;
    }
  }
  const span = `${groupDigits(amount)} ${unit}${amount === 1 ? '' : 's'}`;
  return seconds > 0 ? `in ${span}` : `${span} ago`;
}

const DURATION_UNITS = [
  { symbol: 'd', seconds: 86400 },
  { symbol: 'h', seconds: 3600 },
  { symbol: 'min', seconds: 60 },
  { symbol: 's', seconds: 1 },
] as const;

/** From this many days on, a duration is given in years. */
const DAYS_IN_YEARS = 1000;

/**
 * A length of time in its two largest units, such as `2 h 14 min` or `3 d 4 h`, rounded up so that a countdown
 * reaches `0 s` only when the time is up. From 1,000 days on, it is given in years: `about 12 years`.
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return 'forever';
  let seconds = Math.max(0, Math.ceil(ms / MS_PER_SECOND));
  if (seconds === 0) return '0 s';
  if (seconds >= DAYS_IN_YEARS * 86400) {
    return `about ${groupDigits(Math.round(seconds / (86400 * 365.2425)))} years`;
  }
  // Rounding up to the smaller unit shown can carry into a larger unit, as 23 h 59 min 30 s becomes 1 d, so repeat.
  let largest = 0;
  for (;;) {
    largest = DURATION_UNITS.findIndex((unit) => seconds >= unit.seconds);
    const smaller = DURATION_UNITS[Math.min(largest + 1, DURATION_UNITS.length - 1)];
    const rounded = Math.ceil(seconds / smaller.seconds) * smaller.seconds;
    if (rounded === seconds) break;
    seconds = rounded;
  }
  const big = DURATION_UNITS[largest];
  const parts = [`${groupDigits(Math.floor(seconds / big.seconds))} ${big.symbol}`];
  const small = DURATION_UNITS[largest + 1];
  if (small) {
    const rest = Math.floor((seconds % big.seconds) / small.seconds);
    if (rest) parts.push(`${rest} ${small.symbol}`);
  }
  return parts.join(' ');
}

/**
 * An instant as people say it relative to now, in the zone: `14:32` today, `tomorrow 01:15`, `yesterday 23:50`, then
 * `Friday 18 December, 09:00`, with the year when it is not the current one. Null after the year 9999.
 */
export function formatNearby(ms: number, now: number, zone: TimeZone): string | null {
  if (ms > MAX_MS) return null;
  const fields = toZoned(ms, zone);
  const today = toZoned(now, zone);
  const clock = `${pad(fields.hour)}:${pad(fields.minute)}`;
  const days = daysFromCivil(fields.year, fields.month, fields.day) - daysFromCivil(today.year, today.month, today.day);
  if (days === 0) return clock;
  if (days === 1) return `tomorrow ${clock}`;
  if (days === -1) return `yesterday ${clock}`;
  const weekday = WEEKDAY_NAMES[isoWeekday(fields.year, fields.month, fields.day) - 1];
  const year = fields.year === today.year ? '' : ` ${fields.year}`;
  return `${weekday} ${fields.day} ${MONTH_NAMES[fields.month - 1]}${year}, ${clock}`;
}
