import { civilFromDays, daysInMonth, MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from '@/date/calendar';
import type { TimeZone } from '@/date/zone';

import type { Schedule } from './cron';
import { joinList, MONTHS, ordinal } from './describe';

/**
 * How a daylight-saving change moved a run.
 *
 * - `skipped`: the clocks jumped over the run's time, and it runs at the moment they jumped.
 * - `first`: the run's time happened twice, and it runs the first time only.
 * - `both`: the run's time happened twice, and it runs both times.
 */
export type Adjustment = 'skipped' | 'first' | 'both';

export type Run = { ms: number; adjustment?: Adjustment };

export type NextRuns = { runs: Run[]; never: false } | { runs: []; never: true; reason: string };

/** How far ahead to look. Long enough for 29 February to fall on a given weekday. */
const SEARCH_DAYS = 400 * 366;

/**
 * Whether the day of the month and the day of the week allow a date. When both fields are restricted, that is
 * neither starts with `*`, cron runs on days that match either one. Otherwise a day must match both.
 */
export function dayMatches(schedule: Schedule, day: number, weekday: number): boolean {
  const { dayOfMonth, dayOfWeek } = schedule;
  const byDay = dayOfMonth.values[day];
  const byWeekday = dayOfWeek.values[weekday];
  return dayOfMonth.star || dayOfWeek.star ? byDay && byWeekday : byDay || byWeekday;
}

/**
 * Whether the minute or hour field starts with `*`. Vixie cron and cronie call such a job a wildcard job and treat it
 * differently across daylight-saving changes.
 */
export function isWildcard(schedule: Schedule): boolean {
  return schedule.minute.star || schedule.hour.star;
}

/** The instant the offset changes, between two instants that have different offsets. */
function changeBetween(early: number, late: number, zone: TimeZone): number {
  const after = zone.offsetAt(late);
  let low = early;
  let high = late;
  while (high - low > MS_PER_SECOND) {
    const middle = low + Math.floor((high - low) / 2 / MS_PER_SECOND) * MS_PER_SECOND;
    if (zone.offsetAt(middle) === after) high = middle;
    else low = middle;
  }
  return high;
}

/**
 * The instants at which a job runs for a local date and time.
 *
 * Daylight-saving changes follow Vixie cron and cronie:
 *
 * - When the clocks go forward over the time, a job with fixed minute and hour fields runs once, at the moment of the
 *   change. A wildcard job, with `*` at the start of its minute or hour field, does not run for the missing time.
 * - When the clocks go back and the time happens twice, a job with fixed minute and hour fields runs the first time
 *   only. A wildcard job runs both times, since it follows the clock as it really passes.
 *
 * @param wallMs The local date and time, as milliseconds from 1970-01-01T00:00:00 read as if it were UTC.
 */
export function runsAt(wallMs: number, zone: TimeZone, wildcard: boolean): Run[] {
  // An offset change is rare enough that the offsets a day either side cover every candidate.
  const before = zone.offsetAt(wallMs - MS_PER_DAY);
  const after = zone.offsetAt(wallMs + MS_PER_DAY);
  const candidates = [...new Set([before, zone.offsetAt(wallMs), after])];
  const matches = candidates
    .map((offset) => wallMs - offset * MS_PER_SECOND)
    .filter((ms) => ms + zone.offsetAt(ms) * MS_PER_SECOND === wallMs)
    .sort((a, b) => a - b);
  if (matches.length === 1) return [{ ms: matches[0] }];
  if (matches.length > 1) {
    return wildcard ? matches.map((ms) => ({ ms, adjustment: 'both' })) : [{ ms: matches[0], adjustment: 'first' }];
  }
  if (wildcard) return [];
  // Read with the offset from before the change, the time falls after it; with the offset from after, before it.
  const late = wallMs - before * MS_PER_SECOND;
  const early = wallMs - after * MS_PER_SECOND;
  const change = early < late ? changeBetween(early, late, zone) : late;
  return [{ ms: change, adjustment: 'skipped' }];
}

/** Why a schedule never runs, for one whose days of the month do not exist in its months. */
function neverReason(schedule: Schedule): string {
  const days = schedule.dayOfMonth.values.flatMap((on, day) => (on ? [day] : []));
  const months = schedule.month.values.flatMap((on, month) => (on ? [month] : []));
  const first = Math.min(...days);
  if (!schedule.dayOfMonth.star && schedule.dayOfWeek.star && months.every((month) => daysInMonth(2000, month) < first)) {
    const names = months.map((month) => MONTHS[month - 1]);
    const list = joinList(names);
    const verb = names.length === 1 ? 'has' : 'have';
    return `This schedule never runs: ${list} never ${verb} a ${ordinal(first)} day.`;
  }
  return 'This schedule never runs: no date matches both its day of the month and its day of the week.';
}

/**
 * The next times a schedule runs after an instant, in a time zone.
 *
 * @param after Runs at or before this instant are left out.
 */
export function nextRuns(schedule: Schedule, after: number, zone: TimeZone, count = 5): NextRuns {
  const wildcard = isWildcard(schedule);
  const hours = schedule.hour.values.flatMap((on, hour) => (on ? [hour] : []));
  const minutes = schedule.minute.values.flatMap((on, minute) => (on ? [minute] : []));
  const firstDay = Math.floor((after + zone.offsetAt(after) * MS_PER_SECOND) / MS_PER_DAY);
  const found: Run[] = [];
  let stopAfter = Infinity;
  for (let days = firstDay; days < firstDay + SEARCH_DAYS && days <= stopAfter; days++) {
    const { month, day } = civilFromDays(days);
    // 1970-01-01 was a Thursday, day 4 of the week counted from Sunday.
    const weekday = (((days + 4) % 7) + 7) % 7;
    if (schedule.month.values[month] && dayMatches(schedule, day, weekday)) {
      for (const hour of hours) {
        for (const minute of minutes) {
          const wallMs = days * MS_PER_DAY + hour * MS_PER_HOUR + minute * MS_PER_MINUTE;
          for (const run of runsAt(wallMs, zone, wildcard)) if (run.ms > after) found.push(run);
        }
      }
    }
    // A daylight-saving change can put a run from one day before a run from the day before it, so look one day on.
    if (found.length >= count && stopAfter === Infinity) stopAfter = days + 1;
  }
  if (found.length === 0) return { runs: [], never: true, reason: neverReason(schedule) };
  found.sort((a, b) => a.ms - b.ms);
  const runs = found.filter((run, index) => index === 0 || run.ms !== found[index - 1].ms).slice(0, count);
  return { runs, never: false };
}
