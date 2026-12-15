import { type DateTimeFields, fieldsFromMs, MS_PER_DAY, MS_PER_SECOND, pad } from './calendar';

/** A time zone, given as its offset from UTC at each instant. */
export type TimeZone = {
  /** How the zone is named to the user, such as `Europe/Paris`. */
  name: string;
  /** The zone's offset from UTC at an instant, in whole seconds, positive east of Greenwich. */
  offsetAt: (ms: number) => number;
};

export const utc: TimeZone = { name: 'UTC', offsetAt: () => 0 };

/** A zone whose offset never changes. */
export function fixedZone(offsetSeconds: number, name = `UTC${formatOffset(offsetSeconds)}`): TimeZone {
  return { name, offsetAt: () => offsetSeconds };
}

/**
 * An offset as `+hh:mm`, or `+hh:mm:ss` for the odd historical offset that is not a whole number of minutes. Without
 * the separator, `+hhmm` as in RFC 2822.
 */
export function formatOffset(offsetSeconds: number, separator = ':'): string {
  const sign = offsetSeconds < 0 ? '-' : '+';
  const total = Math.abs(offsetSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${sign}${pad(hours)}${separator}${pad(minutes)}${seconds ? `${separator}${pad(seconds)}` : ''}`;
}

/** The date and time an instant shows on clocks in a zone, with the zone's offset at that instant. */
export function toZoned(ms: number, zone: TimeZone): DateTimeFields & { offset: number } {
  const offset = zone.offsetAt(ms);
  return { ...fieldsFromMs(ms + offset * MS_PER_SECOND), offset };
}

/**
 * How a local date and time was turned into an instant. `skipped`: the clocks jumped over it, as when they go forward
 * in spring, and it was read with the offset from before the jump. `repeated`: it happened twice, as when the clocks
 * go back in autumn, and the first time was taken.
 */
export type LocalAdjustment = 'skipped' | 'repeated';

/**
 * The instant at which clocks in a zone show a date and time.
 *
 * @param wallMs The date and time, as milliseconds from 1970-01-01T00:00:00 read as if it were UTC.
 */
export function fromZoned(wallMs: number, zone: TimeZone): { ms: number; adjustment?: LocalAdjustment } {
  // An offset change is rare enough that the offsets a day either side cover every candidate.
  const before = zone.offsetAt(wallMs - MS_PER_DAY);
  const candidates = [...new Set([before, zone.offsetAt(wallMs), zone.offsetAt(wallMs + MS_PER_DAY)])];
  const matches = candidates
    .map((offset) => wallMs - offset * MS_PER_SECOND)
    .filter((ms) => ms + zone.offsetAt(ms) * MS_PER_SECOND === wallMs)
    .sort((a, b) => a - b);
  if (matches.length === 0) return { ms: wallMs - before * MS_PER_SECOND, adjustment: 'skipped' };
  if (matches.length > 1) return { ms: matches[0], adjustment: 'repeated' };
  return { ms: matches[0] };
}
