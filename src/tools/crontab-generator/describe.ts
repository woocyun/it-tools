import { daysInMonth } from '@/date/calendar';

import type { Field, Schedule } from './cron';

export const MONTHS = [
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

/** Weekday names by cron number, 0 and 7 both Sunday. */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export function ordinal(value: number): string {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  return `${value}${['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'}`;
}

/** Items in a sentence: `a, b and c`. */
export function joinList(items: readonly string[], word = 'and'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Whether a field is `*` or `*` with a step of 1: it leaves nothing out and adds nothing to a description. */
function isEvery(field: Field): boolean {
  return field.parts.length === 1 && field.parts[0].kind === 'range' && field.parts[0].all && field.parts[0].step === 1;
}

/** How to word the parts of one field. */
type Wording = {
  /** One or more single values: `minute 5`, `minutes 5 and 10`, `Monday and Friday`. */
  values: (values: number[]) => string;
  /** A whole field with a step: `every 5 minutes`, `every 2nd day of the month`. */
  everyStep: (step: number) => string;
  /** A range: `every minute from 5 through 10`, `every 2nd month from January through June`. */
  range: (from: number, to: number, step: number) => string;
};

function clockWording(unit: 'minute' | 'hour'): Wording {
  const every = (step: number) => (step === 1 ? `every ${unit}` : `every ${step} ${unit}s`);
  return {
    values: (values) => (values.length === 1 ? `${unit} ${values[0]}` : `${unit}s ${joinList(values.map(String))}`),
    everyStep: every,
    range: (from, to, step) => `${every(step)} from ${from} through ${to}`,
  };
}

function calendarWording(name: (value: number) => string, unit: string, wholeUnit: string): Wording {
  const every = (step: number) => (step === 1 ? 'every' : `every ${ordinal(step)}`);
  return {
    values: (values) => joinList(values.map(name)),
    everyStep: (step) => `${every(step)} ${wholeUnit}`,
    range: (from, to, step) => `${every(step)} ${step === 1 ? unit : wholeUnit} from ${name(from)} through ${name(to)}`,
  };
}

const WORDING: Record<keyof Schedule, Wording> = {
  minute: clockWording('minute'),
  hour: clockWording('hour'),
  dayOfMonth: {
    values: (values) =>
      values.length === 1 ? `day ${values[0]} of the month` : `days ${joinList(values.map(String))} of the month`,
    everyStep: (step) => `every ${ordinal(step)} day of the month`,
    range: (from, to, step) =>
      `every ${step === 1 ? '' : `${ordinal(step)} `}day of the month from ${from} through ${to}`,
  },
  month: calendarWording((value) => MONTHS[value - 1], 'month', 'month'),
  dayOfWeek: calendarWording((value) => WEEKDAYS[value], 'day', 'day of the week'),
};

/** A field in words, without a leading preposition. */
function phrase(field: Field, id: keyof Schedule): string {
  const wording = WORDING[id];
  const values = field.parts.flatMap((part) => (part.kind === 'value' ? [part.value] : []));
  const phrases = values.length > 0 ? [wording.values(values)] : [];
  for (const part of field.parts) {
    if (part.kind === 'value') continue;
    phrases.push(part.all ? wording.everyStep(part.step) : wording.range(part.from, part.to, part.step));
  }
  return joinList(phrases);
}

/** The most single times of day listed by clock time, as `At 09:00 and 17:30`. */
const MAX_TIMES = 6;

function timePhrase(schedule: Schedule): string {
  const { minute, hour } = schedule;
  const onlyValues = (field: Field) => field.parts.every((part) => part.kind === 'value');
  if (onlyValues(minute) && onlyValues(hour)) {
    const minutes = minute.values.flatMap((on, value) => (on ? [value] : []));
    const hours = hour.values.flatMap((on, value) => (on ? [value] : []));
    if (minutes.length * hours.length <= MAX_TIMES) {
      return `At ${joinList(hours.flatMap((h) => minutes.map((m) => `${pad(h)}:${pad(m)}`)))}`;
    }
  }
  const minutes = phrase(minute, 'minute');
  const wholeMinutes = minute.parts.every((part) => part.kind === 'range' && part.all);
  if (isEvery(hour) && wholeMinutes) return capitalize(minutes);
  const start = minutes.startsWith('every') ? capitalize(minutes) : `At ${minutes}`;
  return `${start} past ${phrase(hour, 'hour')}`;
}

export type Description = {
  /** The schedule in one sentence, without a full stop: `At 09:30 on every day from Monday through Friday`. */
  summary: string;
  /** Rules of cron that change what the schedule means, as full sentences. */
  notes: string[];
};

/** The schedule of a cron expression in words. */
export function describeSchedule(schedule: Schedule): Description {
  const { dayOfMonth, dayOfWeek, month } = schedule;
  const words = [timePhrase(schedule)];
  const notes: string[] = [];

  const byDay = !isEvery(dayOfMonth);
  const byWeekday = !isEvery(dayOfWeek);
  if (!dayOfMonth.star && !dayOfWeek.star) {
    words.push(`on ${phrase(dayOfMonth, 'dayOfMonth')} or on ${phrase(dayOfWeek, 'dayOfWeek')}`);
    notes.push(
      'When both the day of the month and the day of the week are restricted, cron runs on days that match either one, not only on days that match both.',
    );
  } else if (byDay && byWeekday) {
    const weekdays = dayOfWeek.values.flatMap((on, value) => (on ? [WEEKDAYS[value]] : []));
    words.push(`on ${phrase(dayOfMonth, 'dayOfMonth')}, if that day is a ${joinList(weekdays, 'or')}`);
    notes.push(
      `Because the ${dayOfMonth.star ? 'day-of-month' : 'day-of-week'} field starts with *, cron runs only on days that match both the day of the month and the day of the week.`,
    );
  } else if (byDay) {
    words.push(`on ${phrase(dayOfMonth, 'dayOfMonth')}`);
  } else if (byWeekday) {
    words.push(`on ${phrase(dayOfWeek, 'dayOfWeek')}`);
  }
  if (!isEvery(month)) words.push(`in ${phrase(month, 'month')}`);

  // Days written out, not a step from *, which nobody reads as asking for the 31st.
  if (byDay && !dayOfMonth.star) {
    const days = dayOfMonth.values.flatMap((on, day) => (on ? [day] : []));
    const months = month.values.flatMap((on, value) => (on ? [value] : []));
    const pairs = months.flatMap((m) => days.map((d) => d <= daysInMonth(2000, m)));
    if (pairs.includes(true) && pairs.includes(false)) {
      notes.push(
        'Cron skips a day that a month does not have, such as the 31st in April, rather than moving it to the last day of the month.',
      );
    }
    if (month.values[2] && dayOfMonth.values[29]) notes.push('29 February comes only in leap years.');
  }

  return { summary: words.join(' '), notes };
}
