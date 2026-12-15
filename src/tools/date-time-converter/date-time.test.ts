import { MAX_MS, MIN_MS, MS_PER_DAY } from './calendar';
import {
  calendarFacts,
  formatExcel,
  formatHttp,
  formatIsoLocal,
  formatIsoUtc,
  formatReadable,
  formatRelative,
  formatUnixMilliseconds,
  formatUnixSeconds,
  type InputFormatId,
  parseDateTime,
} from './date-time';
import { fixedZone, fromZoned, type TimeZone, utc } from './zone';

/** A zone like central Europe's in 2024: UTC+1, and UTC+2 from 31 March to 27 October, changing at 01:00 UTC. */
const SPRING = Date.UTC(2024, 2, 31, 1);
const AUTUMN = Date.UTC(2024, 9, 27, 1);
const europe: TimeZone = {
  name: 'Europe/Test',
  offsetAt: (ms) => (ms >= SPRING && ms < AUTUMN ? 7200 : 3600),
};
const newYork = fixedZone(-5 * 3600, 'America/Test');
const kathmandu = fixedZone(5 * 3600 + 45 * 60);

/** 2024-03-10T14:05:09Z, a Sunday. */
const EXAMPLE = Date.UTC(2024, 2, 10, 14, 5, 9);

const parse = (input: string, format: InputFormatId = 'auto', zone: TimeZone = europe) =>
  parseDateTime(input, format, zone);

/** The instant read from `input`, or what went wrong. */
const read = (input: string, format: InputFormatId = 'auto', zone: TimeZone = europe) => {
  const result = parse(input, format, zone);
  return result.state === 'valid' ? result.ms : result.state;
};

const formatOf = (input: string) => {
  const result = parse(input);
  return result.state === 'valid' ? result.format : result.state;
};

const errorOf = (input: string, format: InputFormatId = 'auto') => {
  const result = parse(input, format);
  return result.state === 'invalid' ? result.error : result.state;
};

describe('formatting', () => {
  it('shows an instant in every format', () => {
    expect(formatIsoUtc(EXAMPLE)).toBe('2024-03-10T14:05:09Z');
    expect(formatIsoLocal(EXAMPLE, europe)).toBe('2024-03-10T15:05:09+01:00');
    expect(formatUnixSeconds(EXAMPLE)).toBe('1710079509');
    expect(formatUnixMilliseconds(EXAMPLE)).toBe('1710079509000');
    expect(formatHttp(EXAMPLE)).toBe('Sun, 10 Mar 2024 14:05:09 GMT');
    expect(formatReadable(EXAMPLE, europe)).toBe('Sunday 10 March 2024, 15:05:09');
    expect(formatReadable(EXAMPLE, 'utc')).toBe('Sunday 10 March 2024, 14:05:09 UTC');
    expect(formatExcel(EXAMPLE)).toBe('45361.58690972');
  });

  it('shows milliseconds only when there are some', () => {
    expect(formatIsoUtc(EXAMPLE + 120)).toBe('2024-03-10T14:05:09.120Z');
    expect(formatIsoLocal(EXAMPLE + 7, newYork)).toBe('2024-03-10T09:05:09.007-05:00');
    expect(formatUnixSeconds(EXAMPLE + 120)).toBe('1710079509.12');
  });

  it('uses the offset in force at the instant', () => {
    expect(formatIsoLocal(Date.UTC(2024, 6, 1, 12), europe)).toBe('2024-07-01T14:00:00+02:00');
    expect(formatIsoLocal(EXAMPLE, kathmandu)).toBe('2024-03-10T19:50:09+05:45');
    expect(formatIsoLocal(EXAMPLE, fixedZone(561))).toBe('2024-03-10T14:14:30+00:09:21');
    expect(formatIsoLocal(EXAMPLE, utc)).toBe('2024-03-10T14:05:09+00:00');
  });

  it('shows the local date when it differs from the UTC date', () => {
    const lateEvening = Date.UTC(2024, 2, 10, 23, 30);
    expect(formatReadable(lateEvening, europe)).toBe('Monday 11 March 2024, 00:30:00');
    expect(formatReadable(lateEvening, 'utc')).toBe('Sunday 10 March 2024, 23:30:00 UTC');
  });

  it('handles dates before 1970', () => {
    const landing = Date.UTC(1969, 6, 20, 20, 17, 40);
    expect(formatUnixSeconds(landing)).toBe('-14182940');
    expect(formatUnixSeconds(-1500)).toBe('-1.5');
    expect(formatUnixSeconds(-1)).toBe('-0.001');
    expect(formatIsoUtc(landing)).toBe('1969-07-20T20:17:40Z');
    expect(formatHttp(landing)).toBe('Sun, 20 Jul 1969 20:17:40 GMT');
    expect(formatIsoUtc(Date.UTC(476, 8, 4))).toBe('0476-09-04T00:00:00Z');
    expect(formatHttp(Date.UTC(476, 8, 4))).toBe('Fri, 04 Sep 0476 00:00:00 GMT');
  });
});

describe('formatExcel', () => {
  it('counts the 29 February 1900 that Excel has', () => {
    expect(formatExcel(Date.UTC(1899, 11, 31))).toBe('0');
    expect(formatExcel(Date.UTC(1900, 0, 1))).toBe('1');
    expect(formatExcel(Date.UTC(1900, 1, 28))).toBe('59');
    expect(formatExcel(Date.UTC(1900, 1, 28, 18))).toBe('59.75');
    expect(formatExcel(Date.UTC(1900, 2, 1))).toBe('61');
    expect(formatExcel(Date.UTC(1970, 0, 1))).toBe('25569');
    expect(formatExcel(Date.UTC(9999, 11, 31))).toBe('2958465');
  });

  it('has no serial date before 1900', () => {
    expect(formatExcel(Date.UTC(1899, 11, 30, 23, 59, 59))).toBeNull();
    expect(formatExcel(-14182940000)).toBe('25404.84560185');
  });

  it('keeps enough decimals to read back the same millisecond', () => {
    for (const ms of [EXAMPLE + 1, EXAMPLE + 999, Date.UTC(9999, 11, 31, 23, 59, 59, 999), Date.UTC(1900, 0, 1, 0, 0, 0, 1)]) {
      expect(read(formatExcel(ms)!, 'excel')).toBe(ms);
    }
  });
});

describe('formatRelative', () => {
  const now = EXAMPLE;

  it('uses the largest unit that fits', () => {
    expect(formatRelative(now, now)).toBe('now');
    expect(formatRelative(now + 400, now)).toBe('now');
    expect(formatRelative(now + 1000, now)).toBe('in 1 second');
    expect(formatRelative(now - 45 * 1000, now)).toBe('45 seconds ago');
    expect(formatRelative(now - 5 * 60 * 1000, now)).toBe('5 minutes ago');
    expect(formatRelative(now + 3 * MS_PER_DAY, now)).toBe('in 3 days');
    expect(formatRelative(now + 3 * MS_PER_DAY + 3 * 3600 * 1000, now)).toBe('in 3 days');
    expect(formatRelative(now - 2 * 3600 * 1000, now)).toBe('2 hours ago');
    expect(formatRelative(now + 45 * MS_PER_DAY, now)).toBe('in 1 month');
    expect(formatRelative(now - 400 * MS_PER_DAY, now)).toBe('1 year ago');
  });

  it('moves up a unit when rounding reaches the next one', () => {
    expect(formatRelative(now + 59.6 * 60 * 1000, now)).toBe('in 1 hour');
    expect(formatRelative(now + 360 * MS_PER_DAY, now)).toBe('in 1 year');
  });

  it('groups the digits of a large number', () => {
    expect(formatRelative(MIN_MS, now)).toBe('2,023 years ago');
  });
});

describe('calendarFacts', () => {
  it('gives the weekday, ISO week and day of the year', () => {
    expect(calendarFacts(EXAMPLE, 'utc')).toEqual({
      weekday: 'Sunday',
      week: 10,
      weekDate: '2024-W10-7',
      dayOfYear: 70,
      daysInYear: 366,
    });
  });

  it('uses the date in the zone', () => {
    const lateEvening = Date.UTC(2024, 2, 10, 23, 30);
    expect(calendarFacts(lateEvening, europe)).toMatchObject({ weekday: 'Monday', week: 11, dayOfYear: 71 });
    expect(calendarFacts(lateEvening, 'utc')).toMatchObject({ weekday: 'Sunday', week: 10, dayOfYear: 70 });
  });
});

describe('fromZoned', () => {
  const wall = (month: number, day: number, hour: number, minute = 0) => Date.UTC(2024, month - 1, day, hour, minute);

  it('turns a local time into an instant', () => {
    expect(fromZoned(wall(3, 10, 15), europe)).toEqual({ ms: wall(3, 10, 14) });
    expect(fromZoned(wall(7, 1, 14), europe)).toEqual({ ms: wall(7, 1, 12) });
  });

  it('reads a time the clocks skipped with the offset from before', () => {
    // At 02:00 local time on 31 March the clocks went to 03:00.
    expect(fromZoned(wall(3, 31, 2, 30), europe)).toEqual({ ms: wall(3, 31, 1, 30), adjustment: 'skipped' });
    expect(fromZoned(wall(3, 31, 3), europe)).toEqual({ ms: wall(3, 31, 1) });
  });

  it('takes the first of a time that happened twice', () => {
    // At 03:00 local time on 27 October the clocks went back to 02:00.
    expect(fromZoned(wall(10, 27, 2, 30), europe)).toEqual({ ms: wall(10, 27, 0, 30), adjustment: 'repeated' });
    expect(fromZoned(wall(10, 27, 3), europe)).toEqual({ ms: wall(10, 27, 2) });
  });
});

describe('parseDateTime', () => {
  describe('ISO 8601', () => {
    it('reads UTC and offsets', () => {
      expect(read('2024-03-10T14:05:09Z')).toBe(EXAMPLE);
      expect(read('2024-03-10t14:05:09z')).toBe(EXAMPLE);
      expect(read('2024-03-10T15:05:09+01:00')).toBe(EXAMPLE);
      expect(read('2024-03-10T15:05:09+0100')).toBe(EXAMPLE);
      expect(read('2024-03-10T15:05:09+01')).toBe(EXAMPLE);
      expect(read('2024-03-10T09:05:09-05:00')).toBe(EXAMPLE);
      expect(read('2024-03-10T19:50:09+05:45')).toBe(EXAMPLE);
      expect(read('2024-03-10T14:14:30+00:09:21')).toBe(EXAMPLE);
      expect(read('2024-03-10 14:05:09Z')).toBe(EXAMPLE);
      expect(read('20240310T140509Z')).toBe(EXAMPLE);
      expect(read('2024-03-10T14:05Z')).toBe(EXAMPLE - 9000);
    });

    it('reads fractions of a second, keeping milliseconds', () => {
      expect(read('2024-03-10T14:05:09.5Z')).toBe(EXAMPLE + 500);
      expect(read('2024-03-10T14:05:09,123Z')).toBe(EXAMPLE + 123);
      expect(read('2024-03-10T14:05:09.123999999Z')).toBe(EXAMPLE + 123);
    });

    it('reads a time with no offset as local time, and says so', () => {
      expect(parse('2024-03-10T15:05:09')).toEqual({
        state: 'valid',
        ms: EXAMPLE,
        format: 'iso',
        note: 'There is no offset. Read as local time in Europe/Test.',
      });
      expect(read('2024-03-10', 'iso', newYork)).toBe(Date.UTC(2024, 2, 10, 5));
    });

    it('notes a local time the clocks skipped', () => {
      const result = parse('2024-03-31T02:30');
      expect(result).toMatchObject({ state: 'valid', ms: Date.UTC(2024, 2, 31, 1, 30) });
      expect(result.state === 'valid' && result.note).toMatch(/did not happen in Europe\/Test/);
    });

    it('reads dates before 1970 and in the first and last years', () => {
      expect(read('1969-07-20T20:17:40Z')).toBe(-14182940000);
      expect(read('0001-01-01T00:00:00Z')).toBe(MIN_MS);
      expect(read('9999-12-31T23:59:59.999Z')).toBe(MAX_MS);
    });

    it('names what is wrong', () => {
      expect(errorOf('2024-02-30')).toBe('February 2024 has 29 days.');
      expect(errorOf('2024-13-01T00:00Z')).toBe('There is no month 13.');
      expect(errorOf('2024-03-10T24:00Z')).toBe('Hours go up to 23.');
      expect(errorOf('2024-03-10T14:05+25:00')).toBe('The offset is out of range.');
      expect(errorOf('0000-01-01T00:00Z')).toBe('The year must be from 1 to 9999.');
      expect(errorOf('0001-01-01T00:00+01:00')).toBe('Dates must fall between the years 1 and 9999.');
      expect(errorOf('2024-03-10T14:05:09Zx', 'iso')).toMatch(/^ISO 8601 looks like/);
      expect(errorOf('2024/03/10', 'iso')).toMatch(/^ISO 8601 looks like/);
    });

    it('treats text cut short as incomplete', () => {
      for (const text of ['2', '2024-', '2024-03-1', '2024-03-10T', '2024-03-10T14:0', '2024-03-10T14:05:09.', '2024-03-10T14:05+0']) {
        expect(parse(text, 'iso')).toEqual({ state: 'incomplete', expected: expect.stringMatching(/^ISO 8601 looks like/) });
      }
    });
  });

  describe('Unix time', () => {
    it('reads seconds and milliseconds', () => {
      expect(read('1710079509', 'unix-seconds')).toBe(EXAMPLE);
      expect(read('1710079509.25', 'unix-seconds')).toBe(EXAMPLE + 250);
      expect(read('+1710079509', 'unix-seconds')).toBe(EXAMPLE);
      expect(read('1710079509000', 'unix-milliseconds')).toBe(EXAMPLE);
      expect(read('1710079509', 'unix-milliseconds')).toBe(1710079509);
    });

    it('reads negative numbers as before 1970', () => {
      expect(read('-14182940', 'unix-seconds')).toBe(-14182940000);
      expect(read('-1.5', 'unix-seconds')).toBe(-1500);
      expect(read('-1', 'unix-milliseconds')).toBe(-1);
    });

    it('rounds down past the millisecond, exactly', () => {
      expect(read('1.001', 'unix-seconds')).toBe(1001);
      expect(read('1.0019', 'unix-seconds')).toBe(1001);
      expect(read('-0.0005', 'unix-seconds')).toBe(-1);
      expect(read('2.9', 'unix-milliseconds')).toBe(2);
    });

    it('knows seconds from milliseconds by their length', () => {
      expect(parse('1710079509')).toMatchObject({ format: 'unix-seconds', ms: EXAMPLE });
      expect(parse('99999999999')).toMatchObject({ format: 'unix-seconds', ms: 99999999999000 });
      expect(parse('100000000000')).toMatchObject({ format: 'unix-milliseconds', ms: 100000000000 });
      expect(parse('1710079509123')).toMatchObject({ format: 'unix-milliseconds', ms: EXAMPLE + 123 });
      expect(parse('-14182940')).toMatchObject({ format: 'unix-seconds', ms: -14182940000 });
      expect(parse('-14182940000')).toMatchObject({ format: 'unix-seconds' });
      expect(parse('-141829400000')).toMatchObject({ format: 'unix-milliseconds', ms: -141829400000 });
      expect(parse('0')).toMatchObject({ format: 'unix-seconds', ms: 0 });
    });

    it('stays within the years 1 to 9999', () => {
      expect(errorOf('253402300800', 'unix-seconds')).toBe('Dates must fall between the years 1 and 9999.');
      expect(read('253402300799', 'unix-seconds')).toBe(253402300799000);
      expect(errorOf('99999999999999999999')).toBe('Dates must fall between the years 1 and 9999.');
    });

    it('treats a sign or a decimal point with nothing after it as incomplete', () => {
      expect(parse('-', 'unix-seconds')).toEqual({ state: 'incomplete', expected: expect.stringMatching(/^Unix time in seconds/) });
      expect(parse('12.', 'unix-seconds').state).toBe('incomplete');
      expect(parse('12.', 'unix-milliseconds').state).toBe('incomplete');
      expect(errorOf('12a', 'unix-seconds')).toMatch(/^Unix time in seconds is a number/);
      expect(errorOf('1e9', 'unix-milliseconds')).toMatch(/^Unix time in milliseconds is a number/);
    });
  });

  describe('RFC 2822 and HTTP dates', () => {
    it('reads all three HTTP forms', () => {
      expect(read('Sun, 10 Mar 2024 14:05:09 GMT')).toBe(EXAMPLE);
      expect(read('Sunday, 10-Mar-24 14:05:09 GMT')).toBe(EXAMPLE);
      expect(read('Sun Mar 10 14:05:09 2024')).toBe(EXAMPLE);
      expect(read('Sun Nov  6 08:49:37 1994', 'http')).toBe(Date.UTC(1994, 10, 6, 8, 49, 37));
    });

    it('reads RFC 2822 offsets and zone names', () => {
      expect(read('Sun, 10 Mar 2024 15:05:09 +0100')).toBe(EXAMPLE);
      expect(read('10 Mar 2024 09:05:09 -0500')).toBe(EXAMPLE);
      expect(read('Sun, 10 Mar 2024 09:05:09 EST')).toBe(EXAMPLE);
      expect(read('Sun, 10 Mar 2024 07:05:09 PDT')).toBe(EXAMPLE);
      expect(read('Sun, 10 Mar 2024 14:05 UT')).toBe(EXAMPLE - 9000);
      expect(read('sun, 10 mar 2024 14:05:09 gmt')).toBe(EXAMPLE);
      expect(formatOf('Sun, 10 Mar 2024 14:05:09 GMT')).toBe('http');
    });

    it('reads two-digit years as RFC 5322 does', () => {
      expect(read('Thursday, 01-Jan-70 00:00:00 GMT')).toBe(0);
      expect(read('Friday, 31-Dec-49 00:00:00 GMT')).toBe(Date.UTC(2049, 11, 31));
    });

    it('handles dates before 1970', () => {
      expect(read('Sun, 20 Jul 1969 20:17:40 GMT')).toBe(-14182940000);
    });

    it('checks the weekday against the date', () => {
      expect(errorOf('Mon, 10 Mar 2024 14:05:09 GMT')).toBe('10 March 2024 is a Sunday, not a Monday.');
    });

    it('names the format when it does not fit', () => {
      expect(errorOf('Sun, 10 Mar 2024 14:05:09 CET', 'http')).toMatch(/^An RFC 2822 or HTTP date looks like/);
      expect(errorOf('Sun, 10 Mar 2024 14:05:09 GMT extra', 'http')).toMatch(/^An RFC 2822 or HTTP date/);
      expect(errorOf('Sun, 10 Mar 2024 14:05:09 +2500', 'http')).toBe('The offset is out of range.');
    });

    it('treats text cut short as incomplete', () => {
      for (const text of ['Sun,', 'Sun, 10 No', 'Sun, 10 Mar 2024', 'Sun, 10 Mar 2024 14:0', 'Sun, 10 Mar 2024 14:05:09', 'Sun, 10 Mar 2024 14:05:09 GM', 'Sun, 10 Mar 2024 14:05:09 +01']) {
        expect(parse(text, 'http').state).toBe('incomplete');
      }
    });
  });

  describe('readable dates', () => {
    it('reads the format it shows', () => {
      expect(read('Sunday 10 March 2024, 15:05:09')).toBe(EXAMPLE);
      expect(read('Sunday 10 March 2024, 14:05:09 UTC')).toBe(EXAMPLE);
      expect(formatOf('Sunday 10 March 2024, 15:05:09')).toBe('readable-local');
      expect(formatOf('Sunday 10 March 2024, 14:05:09 UTC')).toBe('readable-utc');
      expect(read(formatReadable(EXAMPLE, newYork), 'readable-local', newYork)).toBe(EXAMPLE);
      expect(read(formatReadable(EXAMPLE, 'utc'), 'readable-utc')).toBe(EXAMPLE);
    });

    it('reads common ways of writing a date', () => {
      expect(read('March 10, 2024 3:05:09 pm')).toBe(EXAMPLE);
      expect(read('March 10th, 2024 at 3:05:09 PM')).toBe(EXAMPLE);
      expect(read('10th of March 2024 15:05:09')).toBe(EXAMPLE);
      expect(read('Sun, Mar 10 2024, 15:05:09.250')).toBe(EXAMPLE + 250);
      expect(read('10 Sept 2024', 'readable-utc')).toBe(Date.UTC(2024, 8, 10));
      expect(read('10 march 2024 14:05:09 gmt')).toBe(EXAMPLE);
      expect(read('10 March 2024 12:00 am', 'readable-utc')).toBe(Date.UTC(2024, 2, 10));
      expect(read('10 March 2024 12:00 pm', 'readable-utc')).toBe(Date.UTC(2024, 2, 10, 12));
    });

    it('reads a date with no time as midnight', () => {
      expect(read('10 March 2024', 'readable-utc')).toBe(Date.UTC(2024, 2, 10));
      expect(read('10 March 2024', 'readable-local')).toBe(Date.UTC(2024, 2, 9, 23));
    });

    it('says which zone local time is read in', () => {
      expect(parse('10 March 2024')).toMatchObject({ note: 'Read as local time in Europe/Test.' });
    });

    it('names what is wrong', () => {
      expect(errorOf('Monday 10 March 2024')).toBe('10 March 2024 is a Sunday, not a Monday.');
      expect(errorOf('31 April 2024')).toBe('April 2024 has 30 days.');
      expect(errorOf('10 March 2024 13:00 pm')).toBe('With am or pm, the hour goes from 1 to 12.');
      expect(errorOf('10 March 2024 14:00 UTC', 'readable-local')).toMatch(/Pick Readable, UTC/);
      expect(errorOf('10 Marchember 2024', 'readable-local')).toMatch(/^A readable date looks like/);
    });

    it('treats text cut short as incomplete', () => {
      for (const text of ['Sun', 'Sunday 10', 'Sunday 10 Ma', '10 March', '10 March 2024 1', '10 March 2024 14:', '10 March 2024 2:05 p', '10 March 2024 U', '10 March 2024 a']) {
        expect(parse(text).state).toBe('incomplete');
      }
    });
  });

  describe('Excel serial dates', () => {
    it('reads days since 1900, past the 29 February that never was', () => {
      expect(read('1', 'excel')).toBe(Date.UTC(1900, 0, 1));
      expect(read('59.5', 'excel')).toBe(Date.UTC(1900, 1, 28, 12));
      expect(read('61', 'excel')).toBe(Date.UTC(1900, 2, 1));
      expect(read('25569', 'excel')).toBe(0);
      expect(read('45361.58690972', 'excel')).toBe(EXAMPLE);
      expect(read('2958465.99999999', 'excel')).toBe(Date.UTC(9999, 11, 31, 23, 59, 59, 999));
    });

    it('explains day 0 and day 60', () => {
      expect(parse('0.5', 'excel')).toMatchObject({ ms: Date.UTC(1899, 11, 31, 12), note: expect.stringMatching(/0 January 1900/) });
      expect(errorOf('60', 'excel')).toMatch(/29 February 1900, which never happened/);
      expect(errorOf('60.75', 'excel')).toMatch(/never happened/);
    });

    it('accepts no negative numbers or dates after 9999', () => {
      expect(errorOf('-1', 'excel')).toBe('Excel serial dates cannot be negative.');
      expect(errorOf('2958466', 'excel')).toBe('Dates must fall between the years 1 and 9999.');
    });

    it('is only read when picked, since it looks like Unix time', () => {
      expect(formatOf('45361')).toBe('unix-seconds');
    });
  });

  describe('automatic detection', () => {
    it('ignores spaces and line breaks around the text', () => {
      expect(read('  1710079509\n')).toBe(EXAMPLE);
      expect(read('\t2024-03-10T14:05:09Z  ')).toBe(EXAMPLE);
    });

    it('is empty with nothing typed', () => {
      expect(parse('   ')).toEqual({ state: 'empty' });
      expect(parse('', 'iso')).toEqual({ state: 'empty' });
    });

    it('gives the error of the format that read furthest', () => {
      expect(errorOf('2024-02-30T10:00Z')).toBe('February 2024 has 29 days.');
      expect(parse('2024-03-1').state).toBe('incomplete');
    });

    it('says so when nothing fits', () => {
      expect(errorOf('hello')).toMatch(/^This is not a date and time in a format this tool reads/);
    });
  });
});
