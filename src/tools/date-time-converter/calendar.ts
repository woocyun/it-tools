/**
 * Calendar arithmetic on the proleptic Gregorian calendar, with no time zones.
 *
 * Instants are whole milliseconds since 1970-01-01T00:00:00Z, as in Unix time, with no leap seconds. The JavaScript
 * `Date` object is not used, so results do not depend on the engine or on the device's time zone.
 */

export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60 * MS_PER_SECOND;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;
export const MS_PER_DAY = 24 * MS_PER_HOUR;

/** The first and last years the tool handles, so that every year has four digits. */
export const MIN_YEAR = 1;
export const MAX_YEAR = 9999;

/** A date and time of day, with no time zone. Months and days count from 1. */
export type DateTimeFields = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
};

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Monday first, as in ISO 8601: the weekday number is the index plus one. */
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Days from 1970-01-01 to a date, negative before it. */
export function daysFromCivil(year: number, month: number, day: number): number {
  // Counts years from 1 March, so that the leap day falls at the end of the year.
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** The date that is a number of days from 1970-01-01. */
export function civilFromDays(days: number): { year: number; month: number; day: number } {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const dayOfEra = z - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  );
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const shiftedMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1;
  const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9;
  return { year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

/** Milliseconds since 1970-01-01T00:00:00 for a date and time, read as if it were UTC. */
export function msFromFields(fields: DateTimeFields): number {
  const { year, month, day, hour, minute, second, millisecond } = fields;
  return (
    daysFromCivil(year, month, day) * MS_PER_DAY +
    hour * MS_PER_HOUR +
    minute * MS_PER_MINUTE +
    second * MS_PER_SECOND +
    millisecond
  );
}

/** The date and time that is a number of milliseconds from 1970-01-01T00:00:00. */
export function fieldsFromMs(ms: number): DateTimeFields {
  const days = Math.floor(ms / MS_PER_DAY);
  let rest = ms - days * MS_PER_DAY;
  const hour = Math.floor(rest / MS_PER_HOUR);
  rest -= hour * MS_PER_HOUR;
  const minute = Math.floor(rest / MS_PER_MINUTE);
  rest -= minute * MS_PER_MINUTE;
  const second = Math.floor(rest / MS_PER_SECOND);
  return { ...civilFromDays(days), hour, minute, second, millisecond: rest - second * MS_PER_SECOND };
}

/** The ISO weekday of a date: 1 for Monday to 7 for Sunday. */
export function isoWeekday(year: number, month: number, day: number): number {
  // 1970-01-01 was a Thursday.
  return ((((daysFromCivil(year, month, day) + 3) % 7) + 7) % 7) + 1;
}

/** The day of the year, from 1 for 1 January. */
export function dayOfYear(year: number, month: number, day: number): number {
  return daysFromCivil(year, month, day) - daysFromCivil(year, 1, 1) + 1;
}

/**
 * The ISO 8601 week of a date. Weeks start on Monday, and week 1 is the one with the year's first Thursday in it, so
 * the first days of January can belong to the last week of the year before, and the last days of December to week 1
 * of the next.
 */
export function isoWeek(year: number, month: number, day: number): { weekYear: number; week: number } {
  const days = daysFromCivil(year, month, day);
  // The Thursday of the same week decides which year the week belongs to.
  const thursday = civilFromDays(days + 4 - isoWeekday(year, month, day));
  return {
    weekYear: thursday.year,
    week: Math.floor((dayOfYear(thursday.year, thursday.month, thursday.day) - 1) / 7) + 1,
  };
}

/** Whether a set of fields names a real date and time, between the years `MIN_YEAR` and `MAX_YEAR`. */
export function fieldsError(fields: DateTimeFields): string | null {
  const { year, month, day, hour, minute, second } = fields;
  if (year < MIN_YEAR || year > MAX_YEAR) return `The year must be from ${MIN_YEAR} to ${MAX_YEAR}.`;
  if (month < 1 || month > 12) return `There is no month ${month}.`;
  const length = daysInMonth(year, month);
  if (day < 1 || day > length) {
    return day < 1 ? 'Days start at 1.' : `${MONTH_NAMES[month - 1]} ${year} has ${length} days.`;
  }
  if (hour > 23) return 'Hours go up to 23.';
  if (minute > 59) return 'Minutes go up to 59.';
  if (second > 59) return 'Seconds go up to 59. Unix time has no leap seconds.';
  return null;
}

/** The earliest and latest instants the tool handles. */
export const MIN_MS = daysFromCivil(MIN_YEAR, 1, 1) * MS_PER_DAY;
export const MAX_MS = (daysFromCivil(MAX_YEAR, 12, 31) + 1) * MS_PER_DAY - 1;

export function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}
