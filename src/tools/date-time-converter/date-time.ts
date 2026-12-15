import {
  type DateTimeFields,
  daysFromCivil,
  dayOfYear,
  fieldsError,
  fieldsFromMs,
  isoWeek,
  isoWeekday,
  MAX_MS,
  MAX_YEAR,
  MIN_MS,
  MIN_YEAR,
  MONTH_NAMES,
  MS_PER_DAY,
  MS_PER_SECOND,
  msFromFields,
  pad,
  WEEKDAY_NAMES,
} from '@/date/calendar';
import { formatOffset, fromZoned, type TimeZone, toZoned } from '@/date/zone';

export type FormatId =
  | 'iso'
  | 'unix-seconds'
  | 'unix-milliseconds'
  | 'http'
  | 'readable-local'
  | 'readable-utc'
  | 'excel';

export type InputFormatId = 'auto' | FormatId;

type Format = { id: FormatId; name: string; expected: string };

/** The formats a date and time can be typed in, each with a description of what it looks like. */
export const formats: readonly Format[] = [
  {
    id: 'iso',
    name: 'ISO 8601',
    expected:
      'ISO 8601 looks like 2024-03-10T14:05:09Z. In place of the Z, an offset such as +01:00 gives the time zone; with neither, the time is local.',
  },
  {
    id: 'unix-seconds',
    name: 'Unix time in seconds',
    expected: 'Unix time in seconds is a number such as 1710079509, negative before 1970, with an optional fraction.',
  },
  {
    id: 'unix-milliseconds',
    name: 'Unix time in milliseconds',
    expected: 'Unix time in milliseconds is a number such as 1710079509000, negative before 1970.',
  },
  {
    id: 'http',
    name: 'RFC 2822 / HTTP date',
    expected:
      'An RFC 2822 or HTTP date looks like Sun, 10 Mar 2024 14:05:09 GMT, with GMT or an offset such as +0100 at the end.',
  },
  {
    id: 'readable-local',
    name: 'Readable, local time',
    expected: 'A readable date looks like Sunday 10 March 2024, 14:05:09 or March 10, 2024 2:05 pm. The time is optional.',
  },
  {
    id: 'readable-utc',
    name: 'Readable, UTC',
    expected: 'A readable UTC date looks like Sunday 10 March 2024, 14:05:09 UTC. The time is optional.',
  },
  {
    id: 'excel',
    name: 'Excel serial date',
    expected:
      'An Excel serial date is a number of days such as 45361.5869, where 1 is 1 January 1900, with the time of day as a fraction.',
  },
];

export function getFormat(id: FormatId): Format {
  return formats.find((format) => format.id === id)!;
}

export type Parsed =
  | { state: 'empty' }
  /** The text could still become a date: `expected` describes the format. */
  | { state: 'incomplete'; expected: string }
  | { state: 'invalid'; error: string }
  | {
      state: 'valid';
      ms: number;
      format: FormatId;
      /** Something about how the text was read that the user should know. */
      note?: string;
    };

const OUT_OF_RANGE = `Dates must fall between the years ${MIN_YEAR} and ${MAX_YEAR}.`;
const UNRECOGNISED =
  'This is not a date and time in a format this tool reads, such as 2024-03-10T14:05:09Z or 1710079509. Pick the input format to see what it expects.';

/** Thrown inside a parser to stop it. `progress` is how much of the text was read before it stopped. */
class Stop {
  constructor(
    readonly incomplete: boolean,
    readonly error: string,
    readonly progress: number,
  ) {}
}

type Attempt = { ok: true; ms: number; format: FormatId; note?: string } | { ok: false; stop: Stop };

function attempt(parse: () => { ms: number; format: FormatId; note?: string }): Attempt {
  try {
    return { ok: true, ...parse() };
  } catch (error) {
    if (error instanceof Stop) return { ok: false, stop: error };
    throw error;
  }
}

function checkRange(ms: number, length: number): number {
  if (!(ms >= MIN_MS && ms <= MAX_MS)) throw new Stop(false, OUT_OF_RANGE, length);
  return ms;
}

/** Fields typed as local time, turned into an instant in `zone`, with a note on how they were read. */
function fromLocal(fields: DateTimeFields, zone: TimeZone, length: number): { ms: number; note: string } {
  const { ms, adjustment } = fromZoned(msFromFields(fields), zone);
  const note =
    adjustment === 'skipped'
      ? `This time did not happen in ${zone.name}, because the clocks went forward. It is read with the offset from before the change.`
      : adjustment === 'repeated'
        ? `This time happened twice in ${zone.name}, because the clocks went back. The first of the two is shown.`
        : `Read as local time in ${zone.name}.`;
  return { ms: checkRange(ms, length), note };
}

function checkFields(fields: DateTimeFields, length: number) {
  const error = fieldsError(fields);
  if (error) throw new Stop(false, error, length);
}

// ISO 8601

/** Reads ISO 8601 one character at a time. */
class Scanner {
  position = 0;

  constructor(
    readonly text: string,
    readonly expected: string,
  ) {}

  get atEnd(): boolean {
    return this.position >= this.text.length;
  }

  peek(): string {
    return this.text[this.position] ?? '';
  }

  fail(): never {
    if (this.atEnd) throw new Stop(true, this.expected, this.text.length);
    throw new Stop(false, this.expected, this.position);
  }

  /** Reads `count` digits. */
  digits(count: number): number {
    let value = 0;
    for (let index = 0; index < count; index++) {
      if (!/\d/.test(this.peek())) this.fail();
      value = value * 10 + Number(this.text[this.position++]);
    }
    return value;
  }

  /** Reads one of `characters`, and returns it. */
  oneOf(characters: string): string {
    const character = this.peek();
    if (character === '' || !characters.includes(character)) this.fail();
    this.position++;
    return character;
  }

  /** Reads one of `characters` if it comes next. */
  optional(characters: string): boolean {
    const character = this.peek();
    if (character === '' || !characters.includes(character)) return false;
    this.position++;
    return true;
  }
}

/**
 * Reads ISO 8601 in its extended (`2024-03-10T14:05:09.123+01:00`) or basic (`20240310T140509Z`) form. The time, the
 * seconds and the fraction are optional. A space can stand in for the `T`, and a comma for the decimal point.
 */
function parseIso(text: string, zone: TimeZone): { ms: number; format: FormatId; note?: string } {
  const scanner = new Scanner(text, getFormat('iso').expected);
  const year = scanner.digits(4);
  const extended = scanner.optional('-');
  const month = scanner.digits(2);
  if (extended) scanner.oneOf('-');
  const day = scanner.digits(2);
  const fields: DateTimeFields = { year, month, day, hour: 0, minute: 0, second: 0, millisecond: 0 };

  if (!scanner.atEnd) {
    scanner.oneOf('Tt ');
    fields.hour = scanner.digits(2);
    const colons = scanner.optional(':');
    fields.minute = scanner.digits(2);
    if (colons ? scanner.optional(':') : /\d/.test(scanner.peek())) {
      fields.second = scanner.digits(2);
      if (scanner.optional('.,')) {
        // Digits past the millisecond are dropped.
        let fraction = '';
        do fraction += String(scanner.digits(1));
        while (/\d/.test(scanner.peek()));
        fields.millisecond = Number(fraction.slice(0, 3).padEnd(3, '0'));
      }
    }
  }

  let offset: number | null = null;
  if (scanner.optional('Zz')) {
    offset = 0;
  } else if (!scanner.atEnd) {
    const sign = scanner.oneOf('+-') === '-' ? -1 : 1;
    const hours = scanner.digits(2);
    let minutes = 0;
    let seconds = 0;
    if (!scanner.atEnd) {
      const colon = scanner.optional(':');
      minutes = scanner.digits(2);
      if (colon && scanner.optional(':')) seconds = scanner.digits(2);
    }
    if (hours > 23 || minutes > 59 || seconds > 59) throw new Stop(false, 'The offset is out of range.', text.length);
    offset = sign * (hours * 3600 + minutes * 60 + seconds);
  }
  if (!scanner.atEnd) scanner.fail();

  checkFields(fields, text.length);
  if (offset === null) {
    const { ms, note } = fromLocal(fields, zone, text.length);
    return { ms, format: 'iso', note: `There is no offset. ${note}` };
  }
  return { ms: checkRange(msFromFields(fields) - offset * MS_PER_SECOND, text.length), format: 'iso' };
}

// Numbers

/** What could still become a number, and the progress through a number that went wrong. */
function numberProgress(text: string, signs: string): Stop {
  const prefix = new RegExp(`^[${signs}]?(\\d+(\\.\\d*)?)?`).exec(text)![0];
  return new Stop(prefix.length === text.length, '', prefix.length);
}

/** A decimal number, scaled by `factor` and rounded down to a whole number, exactly. */
function scaledNumber(text: string, factor: bigint, round: 'floor' | 'nearest'): bigint {
  const [whole, fraction = ''] = text.replace(/^[+-]/, '').split('.');
  const negative = text.startsWith('-');
  let numerator = BigInt(whole + fraction) * factor;
  const denominator = 10n ** BigInt(fraction.length);
  if (round === 'nearest') numerator += denominator / 2n;
  const quotient = numerator / denominator;
  const exact = quotient * denominator === numerator;
  // Division truncates toward zero, so a negative number with a remainder is one too high.
  return negative ? -quotient - (exact ? 0n : 1n) : quotient;
}

const NUMBER = /^[+-]?\d+(\.\d+)?$/;

/**
 * Reads Unix time. A fraction of a second or millisecond past the millisecond is rounded down.
 *
 * @param unit `auto` takes a number of up to 11 digits as seconds, which reaches the year 5138, and a longer one as
 * milliseconds, which starts in 1973.
 */
function parseUnix(text: string, unit: 'seconds' | 'milliseconds' | 'auto') {
  const expected = getFormat(unit === 'milliseconds' ? 'unix-milliseconds' : 'unix-seconds').expected;
  if (!NUMBER.test(text)) {
    const stop = numberProgress(text, '+-');
    throw new Stop(stop.incomplete, expected, stop.progress);
  }
  const resolved = unit === 'auto' ? (text.replace(/^[+-]/, '').split('.')[0].replace(/^0+/, '').length > 11 ? 'milliseconds' : 'seconds') : unit;
  const ms = scaledNumber(text, resolved === 'seconds' ? 1000n : 1n, 'floor');
  if (ms < BigInt(MIN_MS) || ms > BigInt(MAX_MS)) throw new Stop(false, OUT_OF_RANGE, text.length);
  return { ms: Number(ms), format: resolved === 'seconds' ? 'unix-seconds' : 'unix-milliseconds' } as const;
}

/** Day 1 of the Excel 1900 date system, and where day 61, 1 March 1900, would be counted from. */
const EXCEL_DAY_ZERO = daysFromCivil(1899, 12, 31);
const EXCEL_DAY_ZERO_AFTER_LEAP_BUG = daysFromCivil(1899, 12, 30);

/**
 * Reads an Excel serial date in the 1900 date system, as UTC.
 *
 * Excel counts 1900 as a leap year, as Lotus 1-2-3 did, so its day 60 is a 29 February 1900 that never was, and every
 * day after that is counted one too high.
 */
function parseExcel(text: string) {
  const { expected } = getFormat('excel');
  if (text.startsWith('-')) throw new Stop(false, 'Excel serial dates cannot be negative.', 0);
  if (!NUMBER.test(text)) {
    const stop = numberProgress(text, '+');
    throw new Stop(stop.incomplete, expected, stop.progress);
  }
  const serialMs = Number(scaledNumber(text, BigInt(MS_PER_DAY), 'nearest'));
  const serialDay = Math.floor(serialMs / MS_PER_DAY);
  if (serialDay === 60) {
    throw new Stop(false, 'Excel’s day 60 is 29 February 1900, which never happened: 1900 was not a leap year.', text.length);
  }
  const dayZero = serialDay > 60 ? EXCEL_DAY_ZERO_AFTER_LEAP_BUG : EXCEL_DAY_ZERO;
  const ms = checkRange(dayZero * MS_PER_DAY + serialMs, text.length);
  const note =
    serialDay === 0 ? 'Excel shows day 0 as 0 January 1900, which is 31 December 1899.' : 'Read as a UTC date and time.';
  return { ms, format: 'excel' as const, note };
}

// Words

type Token = { kind: 'word' | 'number' | 'symbol'; text: string; start: number };

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const match of text.matchAll(/([A-Za-z]+)|(\d+)|(\S)/g)) {
    tokens.push({ kind: match[1] ? 'word' : match[2] ? 'number' : 'symbol', text: match[0], start: match.index });
  }
  return tokens;
}

type Choice<T> = { names: readonly string[]; value: T };

const MONTHS: Choice<number>[] = MONTH_NAMES.map((name, index) => ({
  names: [name.toLowerCase(), name.slice(0, 3).toLowerCase(), ...(index === 8 ? ['sept'] : [])],
  value: index + 1,
}));

const MONTH_ABBREVIATIONS: Choice<number>[] = MONTHS.map(({ names, value }) => ({ names: [names[1]], value }));

const WEEKDAYS: Choice<number>[] = WEEKDAY_NAMES.map((name, index) => ({
  names: [name.toLowerCase(), name.slice(0, 3).toLowerCase()],
  value: index + 1,
}));

/** Reads a date written with words, one token at a time. */
class Reader {
  index = 0;
  readonly tokens: Token[];

  constructor(
    readonly text: string,
    readonly expected: string,
  ) {
    this.tokens = tokenize(text);
  }

  get atEnd(): boolean {
    return this.index >= this.tokens.length;
  }

  peek(): Token | undefined {
    return this.tokens[this.index];
  }

  /** Whether the next token is the last one, so that more could still be typed onto it. */
  get atLast(): boolean {
    return this.index === this.tokens.length - 1;
  }

  fail(): never {
    if (this.atEnd) throw new Stop(true, this.expected, this.text.length);
    throw new Stop(false, this.expected, this.peek()!.start);
  }

  /** Reads a number of `min` to `max` digits. */
  number(min: number, max: number): number {
    const token = this.peek();
    if (!token || token.kind !== 'number' || token.text.length > max) this.fail();
    if (token.text.length < min) {
      if (this.atLast) throw new Stop(true, this.expected, this.text.length);
      this.fail();
    }
    this.index++;
    return Number(token.text);
  }

  isNumber(): boolean {
    return this.peek()?.kind === 'number';
  }

  symbol(character: string): boolean {
    if (this.peek()?.text !== character) return false;
    this.index++;
    return true;
  }

  expectSymbol(character: string) {
    if (!this.symbol(character)) this.fail();
  }

  /** Reads one of the words in `choices`, if it comes next, ignoring case. */
  word<T>(choices: readonly Choice<T>[]): T | undefined {
    const token = this.peek();
    if (token?.kind !== 'word') return undefined;
    const text = token.text.toLowerCase();
    const choice = choices.find(({ names }) => names.includes(text));
    if (choice) {
      this.index++;
      return choice.value;
    }
    // A word cut short at the end of the text is still being typed.
    if (this.atLast && choices.some(({ names }) => names.some((name) => name.startsWith(text)))) {
      throw new Stop(true, this.expected, this.text.length);
    }
    return undefined;
  }

  expectWord<T>(choices: readonly Choice<T>[]): T {
    const value = this.word(choices);
    if (value === undefined) this.fail();
    return value;
  }

  /** Reads `hh:mm`, then optionally `:ss` and a fraction of a second. */
  time(fields: DateTimeFields, fraction: boolean) {
    fields.hour = this.number(1, 2);
    this.expectSymbol(':');
    fields.minute = this.number(2, 2);
    if (this.symbol(':')) {
      fields.second = this.number(2, 2);
      if (fraction && this.symbol('.')) {
        const token = this.peek();
        if (!token || token.kind !== 'number') this.fail();
        this.index++;
        fields.millisecond = Number(token.text.slice(0, 3).padEnd(3, '0'));
      }
    }
  }

  end() {
    if (!this.atEnd) this.fail();
  }
}

function checkWeekday(weekday: number | undefined, fields: DateTimeFields, length: number) {
  if (weekday === undefined) return;
  const actual = isoWeekday(fields.year, fields.month, fields.day);
  if (actual !== weekday) {
    throw new Stop(
      false,
      `${fields.day} ${MONTH_NAMES[fields.month - 1]} ${fields.year} is a ${WEEKDAY_NAMES[actual - 1]}, not a ${WEEKDAY_NAMES[weekday - 1]}.`,
      length,
    );
  }
}

/** Two-digit years, as in RFC 850 dates: 00 to 49 are 2000 to 2049, 50 to 99 are 1950 to 1999 (RFC 5322). */
function fullYear(reader: Reader): number {
  const token = reader.peek();
  if (token?.kind === 'number' && token.text.length === 2) return 2000 + reader.number(2, 2) - (Number(token.text) >= 50 ? 100 : 0);
  return reader.number(4, 4);
}

const GMT: Choice<number>[] = [{ names: ['gmt', 'ut', 'utc', 'z'], value: 0 }];

/** The zone names RFC 2822 still accepts, for North American time zones. */
const NAMED_ZONES: Choice<number>[] = [
  ...GMT,
  ...(
    [
      ['est', -5],
      ['edt', -4],
      ['cst', -6],
      ['cdt', -5],
      ['mst', -7],
      ['mdt', -6],
      ['pst', -8],
      ['pdt', -7],
    ] as const
  ).map(([name, hours]) => ({ names: [name], value: hours * 3600 })),
];

/**
 * Reads the date formats of email and HTTP: RFC 2822 (`Sun, 10 Mar 2024 14:05:09 +0100`), and the three that HTTP
 * accepts in headers (RFC 7231): `Sun, 10 Mar 2024 14:05:09 GMT`, the old RFC 850 `Sunday, 10-Mar-24 14:05:09 GMT`
 * and C's asctime `Sun Mar 10 14:05:09 2024`, which is in UTC.
 */
function parseHttp(text: string) {
  const reader = new Reader(text, getFormat('http').expected);
  const weekday = reader.word(WEEKDAYS);
  if (weekday !== undefined) reader.symbol(',');
  const fields: DateTimeFields = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0, millisecond: 0 };
  let offset = 0;

  const asctimeMonth = reader.word(MONTH_ABBREVIATIONS);
  if (asctimeMonth !== undefined) {
    fields.month = asctimeMonth;
    fields.day = reader.number(1, 2);
    reader.time(fields, false);
    fields.year = reader.number(4, 4);
  } else {
    fields.day = reader.number(1, 2);
    const dashes = reader.symbol('-');
    fields.month = reader.expectWord(MONTH_ABBREVIATIONS);
    if (dashes) reader.expectSymbol('-');
    fields.year = fullYear(reader);
    reader.time(fields, false);
    const named = reader.word(NAMED_ZONES);
    if (named !== undefined) {
      offset = named;
    } else {
      const sign = reader.symbol('+') ? 1 : reader.symbol('-') ? -1 : reader.fail();
      const digits = reader.number(4, 4);
      const hours = Math.floor(digits / 100);
      const minutes = digits % 100;
      if (hours > 23 || minutes > 59) throw new Stop(false, 'The offset is out of range.', text.length);
      offset = sign * (hours * 3600 + minutes * 60);
    }
  }
  reader.end();

  checkFields(fields, text.length);
  checkWeekday(weekday, fields, text.length);
  return { ms: checkRange(msFromFields(fields) - offset * MS_PER_SECOND, text.length), format: 'http' as const };
}

const ORDINALS: Choice<true>[] = [{ names: ['st', 'nd', 'rd', 'th'], value: true }];
const MERIDIEMS: Choice<'am' | 'pm'>[] = [
  { names: ['am'], value: 'am' },
  { names: ['pm'], value: 'pm' },
];

/**
 * Reads a date and time as people write it, in English: `Sunday 10 March 2024, 14:05:09`, `March 10th, 2024 at
 * 2:05 pm`, `10 Mar 2024`. The weekday and time are optional. A `UTC` or `GMT` at the end makes it UTC.
 *
 * @param mode Whether the text must be local time or UTC, or may be either.
 */
function parseReadable(text: string, zone: TimeZone, mode: 'local' | 'utc' | 'either') {
  const reader = new Reader(text, getFormat(mode === 'utc' ? 'readable-utc' : 'readable-local').expected);
  const weekday = reader.word(WEEKDAYS);
  if (weekday !== undefined) reader.symbol(',');
  const fields: DateTimeFields = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0, millisecond: 0 };

  const month = reader.word(MONTHS);
  if (month !== undefined) {
    fields.month = month;
    fields.day = reader.number(1, 2);
    reader.word(ORDINALS);
  } else {
    fields.day = reader.number(1, 2);
    reader.word(ORDINALS);
    reader.word([{ names: ['of'], value: true }]);
    fields.month = reader.expectWord(MONTHS);
  }
  reader.symbol(',');
  fields.year = reader.number(4, 4);

  reader.symbol(',');
  const at = reader.word([{ names: ['at'], value: true }]);
  if (at || reader.isNumber()) {
    reader.time(fields, true);
    const meridiem = reader.word(MERIDIEMS);
    if (meridiem) {
      if (fields.hour < 1 || fields.hour > 12) {
        throw new Stop(false, 'With am or pm, the hour goes from 1 to 12.', text.length);
      }
      fields.hour = (fields.hour % 12) + (meridiem === 'pm' ? 12 : 0);
    }
  }
  const isUtc = reader.word(GMT) !== undefined;
  reader.end();

  checkFields(fields, text.length);
  checkWeekday(weekday, fields, text.length);
  if (isUtc && mode === 'local') {
    throw new Stop(false, 'This date ends in UTC. Pick Readable, UTC as the input format to read it.', text.length);
  }
  if (isUtc || mode === 'utc') {
    return { ms: checkRange(msFromFields(fields), text.length), format: 'readable-utc' as const };
  }
  const { ms, note } = fromLocal(fields, zone, text.length);
  return { ms, format: 'readable-local' as const, note };
}

/**
 * Reads a date and time typed in a format, or in any format when `format` is `auto`. Spaces and line breaks around
 * the text are ignored.
 *
 * @param zone The time zone of local times.
 */
export function parseDateTime(input: string, format: InputFormatId, zone: TimeZone): Parsed {
  const text = input.trim();
  if (text === '') return { state: 'empty' };

  const parsers: Record<FormatId, () => { ms: number; format: FormatId; note?: string }> = {
    iso: () => parseIso(text, zone),
    'unix-seconds': () => parseUnix(text, 'seconds'),
    'unix-milliseconds': () => parseUnix(text, 'milliseconds'),
    http: () => parseHttp(text),
    'readable-local': () => parseReadable(text, zone, 'local'),
    'readable-utc': () => parseReadable(text, zone, 'utc'),
    excel: () => parseExcel(text),
  };

  let attempts: Attempt[];
  if (format === 'auto') {
    // In order of preference. An Excel serial date looks like Unix time, so it is only read when picked.
    attempts = [
      attempt(() => parseUnix(text, 'auto')),
      attempt(parsers.iso),
      attempt(parsers.http),
      attempt(() => parseReadable(text, zone, 'either')),
    ];
  } else {
    attempts = [attempt(parsers[format])];
  }

  const success = attempts.find((result) => result.ok);
  if (success?.ok) {
    const { ms, format: found, note } = success;
    return note ? { state: 'valid', ms, format: found, note } : { state: 'valid', ms, format: found };
  }

  // The format that read furthest before it stopped is the likeliest one.
  const stops = attempts.map((result) => (result.ok ? null : result.stop)).filter((stop) => stop !== null);
  const best = stops.reduce((a, b) => (b.progress > a.progress ? b : a));
  if (format === 'auto' && best.progress === 0) return { state: 'invalid', error: UNRECOGNISED };
  return best.incomplete ? { state: 'incomplete', expected: best.error } : { state: 'invalid', error: best.error };
}

// Output

function isoDate({ year, month, day }: DateTimeFields): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function clock({ hour, minute, second }: DateTimeFields): string {
  return `${pad(hour)}:${pad(minute)}:${pad(second)}`;
}

function isoTime(fields: DateTimeFields): string {
  return `${clock(fields)}${fields.millisecond ? `.${pad(fields.millisecond, 3)}` : ''}`;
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

/** Unix time in seconds, with a fraction when the milliseconds are not zero. */
export function formatUnixSeconds(ms: number): string {
  const sign = ms < 0 ? '-' : '';
  const whole = Math.floor(Math.abs(ms) / MS_PER_SECOND);
  const fraction = pad(Math.abs(ms) % MS_PER_SECOND, 3).replace(/0+$/, '');
  return `${sign}${whole}${fraction ? `.${fraction}` : ''}`;
}

export function formatUnixMilliseconds(ms: number): string {
  return String(ms);
}

/** `Sun, 10 Mar 2024 14:05:09 GMT`, the form HTTP uses in headers, which is also valid RFC 2822. */
export function formatHttp(ms: number): string {
  const fields = fieldsFromMs(ms);
  const weekday = WEEKDAY_NAMES[isoWeekday(fields.year, fields.month, fields.day) - 1].slice(0, 3);
  const month = MONTH_NAMES[fields.month - 1].slice(0, 3);
  return `${weekday}, ${pad(fields.day)} ${month} ${pad(fields.year, 4)} ${clock(fields)} GMT`;
}

/** `Sunday 10 March 2024, 15:05:09` in the zone, followed by `UTC` when the zone is UTC. */
export function formatReadable(ms: number, zone: TimeZone | 'utc'): string {
  const fields = zone === 'utc' ? fieldsFromMs(ms) : toZoned(ms, zone);
  const weekday = WEEKDAY_NAMES[isoWeekday(fields.year, fields.month, fields.day) - 1];
  const date = `${weekday} ${fields.day} ${MONTH_NAMES[fields.month - 1]} ${pad(fields.year, 4)}`;
  return `${date}, ${clock(fields)}${zone === 'utc' ? ' UTC' : ''}`;
}

/**
 * The Excel serial date of an instant in UTC, to 8 decimal places, which is close enough to read back to the same
 * millisecond. `null` before 1900, where the 1900 date system has no serial dates.
 */
export function formatExcel(ms: number): string | null {
  const days = Math.floor(ms / MS_PER_DAY);
  if (days < EXCEL_DAY_ZERO) return null;
  // Dates from 1 March 1900 are a day further on, past the 29 February 1900 Excel counts.
  const serialMs = BigInt(ms - (days >= daysFromCivil(1900, 3, 1) ? EXCEL_DAY_ZERO_AFTER_LEAP_BUG : EXCEL_DAY_ZERO) * MS_PER_DAY);
  const scale = 10n ** 8n;
  const dayMs = BigInt(MS_PER_DAY);
  const rounded = (serialMs * scale * 2n + dayMs) / (dayMs * 2n);
  const fraction = String(rounded % scale).padStart(8, '0').replace(/0+$/, '');
  return `${rounded / scale}${fraction ? `.${fraction}` : ''}`;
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
  const grouped = String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const span = `${grouped} ${unit}${amount === 1 ? '' : 's'}`;
  return seconds > 0 ? `in ${span}` : `${span} ago`;
}

export type CalendarFacts = {
  weekday: string;
  /** The ISO 8601 week number, from 1 to 53. */
  week: number;
  /** The ISO week date, such as `2024-W10-7`: the year the week belongs to, the week and the weekday. */
  weekDate: string;
  dayOfYear: number;
  daysInYear: number;
};

/** Facts about the date an instant falls on in a zone. */
export function calendarFacts(ms: number, zone: TimeZone | 'utc'): CalendarFacts {
  const { year, month, day } = zone === 'utc' ? fieldsFromMs(ms) : toZoned(ms, zone);
  const weekday = isoWeekday(year, month, day);
  const { weekYear, week } = isoWeek(year, month, day);
  return {
    weekday: WEEKDAY_NAMES[weekday - 1],
    week,
    weekDate: `${pad(weekYear, 4)}-W${pad(week)}-${weekday}`,
    dayOfYear: dayOfYear(year, month, day),
    daysInYear: dayOfYear(year, 12, 31),
  };
}
