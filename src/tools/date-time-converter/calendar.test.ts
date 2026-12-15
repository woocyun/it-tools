import {
  civilFromDays,
  dayOfYear,
  daysFromCivil,
  fieldsError,
  fieldsFromMs,
  isoWeek,
  isoWeekday,
  MAX_MS,
  MIN_MS,
  msFromFields,
} from './calendar';

const fields = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0, millisecond = 0) => ({
  year,
  month,
  day,
  hour,
  minute,
  second,
  millisecond,
});

describe('daysFromCivil and civilFromDays', () => {
  it('count days from 1970-01-01', () => {
    expect(daysFromCivil(1970, 1, 1)).toBe(0);
    expect(daysFromCivil(1969, 12, 31)).toBe(-1);
    expect(daysFromCivil(2000, 3, 1)).toBe(11017);
    expect(civilFromDays(0)).toEqual({ year: 1970, month: 1, day: 1 });
    expect(civilFromDays(-1)).toEqual({ year: 1969, month: 12, day: 31 });
  });

  it('agree with Date.UTC on the first of every month across four centuries', () => {
    // Date.UTC uses the same calendar with no time zone, so it does not depend on the machine.
    for (let year = 1600; year <= 2400; year += 7) {
      for (let month = 1; month <= 12; month++) {
        const days = Date.UTC(year, month - 1, 1) / 86400000;
        expect(daysFromCivil(year, month, 1)).toBe(days);
        expect(civilFromDays(days)).toEqual({ year, month, day: 1 });
      }
    }
  });

  it('round-trip every day around leap days', () => {
    for (let days = daysFromCivil(1899, 12, 1); days < daysFromCivil(1901, 4, 1); days++) {
      const { year, month, day } = civilFromDays(days);
      expect(daysFromCivil(year, month, day)).toBe(days);
    }
    expect(civilFromDays(daysFromCivil(2000, 2, 29))).toEqual({ year: 2000, month: 2, day: 29 });
    expect(civilFromDays(daysFromCivil(1900, 2, 28) + 1)).toEqual({ year: 1900, month: 3, day: 1 });
  });
});

describe('msFromFields and fieldsFromMs', () => {
  it('split an instant into its date and time', () => {
    expect(fieldsFromMs(1710079509123)).toEqual(fields(2024, 3, 10, 14, 5, 9, 123));
    expect(msFromFields(fields(2024, 3, 10, 14, 5, 9, 123))).toBe(1710079509123);
  });

  it('handle instants before 1970', () => {
    expect(fieldsFromMs(-1)).toEqual(fields(1969, 12, 31, 23, 59, 59, 999));
    expect(fieldsFromMs(-14182940000)).toEqual(fields(1969, 7, 20, 20, 17, 40));
    expect(msFromFields(fields(1969, 7, 20, 20, 17, 40))).toBe(-14182940000);
  });

  it('cover the years 1 to 9999', () => {
    expect(fieldsFromMs(MIN_MS)).toEqual(fields(1, 1, 1));
    expect(fieldsFromMs(MAX_MS)).toEqual(fields(9999, 12, 31, 23, 59, 59, 999));
  });
});

describe('isoWeekday, dayOfYear and isoWeek', () => {
  it('find the weekday, Monday first', () => {
    expect(isoWeekday(1970, 1, 1)).toBe(4);
    expect(isoWeekday(2024, 3, 10)).toBe(7);
    expect(isoWeekday(2024, 3, 11)).toBe(1);
    expect(isoWeekday(1, 1, 1)).toBe(1);
  });

  it('counts days of the year from 1', () => {
    expect(dayOfYear(2024, 1, 1)).toBe(1);
    expect(dayOfYear(2024, 3, 10)).toBe(70);
    expect(dayOfYear(2024, 12, 31)).toBe(366);
    expect(dayOfYear(2023, 12, 31)).toBe(365);
  });

  it('puts the first and last days of a year in the right ISO week', () => {
    expect(isoWeek(2024, 3, 10)).toEqual({ weekYear: 2024, week: 10 });
    // 1 January 2021 was a Friday, in the last week of 2020, which had 53.
    expect(isoWeek(2021, 1, 1)).toEqual({ weekYear: 2020, week: 53 });
    expect(isoWeek(2021, 1, 4)).toEqual({ weekYear: 2021, week: 1 });
    // 31 December 2024 was a Tuesday, in week 1 of 2025.
    expect(isoWeek(2024, 12, 31)).toEqual({ weekYear: 2025, week: 1 });
    expect(isoWeek(2024, 12, 29)).toEqual({ weekYear: 2024, week: 52 });
    expect(isoWeek(2026, 12, 31)).toEqual({ weekYear: 2026, week: 53 });
  });
});

describe('fieldsError', () => {
  it('accepts a real date and time', () => {
    expect(fieldsError(fields(2024, 2, 29, 23, 59, 59))).toBeNull();
  });

  it('names what is wrong', () => {
    expect(fieldsError(fields(2023, 2, 29))).toBe('February 2023 has 28 days.');
    expect(fieldsError(fields(1900, 2, 29))).toBe('February 1900 has 28 days.');
    expect(fieldsError(fields(2024, 13, 1))).toBe('There is no month 13.');
    expect(fieldsError(fields(2024, 4, 31))).toBe('April 2024 has 30 days.');
    expect(fieldsError(fields(2024, 4, 0))).toBe('Days start at 1.');
    expect(fieldsError(fields(2024, 4, 1, 24))).toBe('Hours go up to 23.');
    expect(fieldsError(fields(2024, 4, 1, 0, 60))).toBe('Minutes go up to 59.');
    expect(fieldsError(fields(2016, 12, 31, 23, 59, 60))).toBe('Seconds go up to 59. Unix time has no leap seconds.');
    expect(fieldsError(fields(0, 1, 1))).toBe('The year must be from 1 to 9999.');
  });
});
