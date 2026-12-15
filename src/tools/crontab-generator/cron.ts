/**
 * Reads five-field cron expressions the way Vixie cron and cronie read the time fields of a crontab line.
 *
 * Each field is a comma-separated list of parts: `*`, a number, or a range `a-b`, where `*` and ranges may take a step
 * after a slash, as in `1-30/5`. Months and weekdays may also be given by their three-letter English names, in
 * any case. Weekday 0 and 7 are both Sunday.
 */

export type FieldId = 'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek';

export type FieldSpec = {
  id: FieldId;
  /** Name of the field, as in messages: `Day of month`. */
  label: string;
  min: number;
  max: number;
  /** Names that stand for numbers, lowercase, the first for `min`. */
  names?: readonly string[];
};

export const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;
export const WEEKDAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export const FIELDS: readonly FieldSpec[] = [
  { id: 'minute', label: 'Minute', min: 0, max: 59 },
  { id: 'hour', label: 'Hour', min: 0, max: 23 },
  { id: 'dayOfMonth', label: 'Day of month', min: 1, max: 31 },
  { id: 'month', label: 'Month', min: 1, max: 12, names: MONTH_NAMES },
  { id: 'dayOfWeek', label: 'Day of week', min: 0, max: 7, names: WEEKDAY_NAMES },
];

/** One comma-separated part of a field. A part written `*` is a range over the whole field. */
export type Part =
  | { kind: 'value'; value: number }
  | { kind: 'range'; from: number; to: number; step: number; all: boolean };

export type Field = {
  /** The field as typed. */
  text: string;
  parts: Part[];
  /**
   * Whether each value from 0 to the field's maximum is in the field. For the day of the week the list has 7 entries,
   * with 7 counted as 0, Sunday.
   */
  values: boolean[];
  /**
   * Whether the field starts with `*`. Cron decides how the day of the month and the day of the week combine by this
   * alone, so `*` with a step counts as `*` there even though it leaves days out.
   */
  star: boolean;
};

export type Schedule = Record<FieldId, Field>;

export type Shortcut = { name: string; expression: string };

/** The `@` shortcuts cron accepts in place of the five fields, and the fields each stands for. */
export const SHORTCUTS: readonly Shortcut[] = [
  { name: '@yearly', expression: '0 0 1 1 *' },
  { name: '@annually', expression: '0 0 1 1 *' },
  { name: '@monthly', expression: '0 0 1 * *' },
  { name: '@weekly', expression: '0 0 * * 0' },
  { name: '@daily', expression: '0 0 * * *' },
  { name: '@midnight', expression: '0 0 * * *' },
  { name: '@hourly', expression: '0 * * * *' },
];

export type ParsedCron =
  | { state: 'empty' }
  /** The text could become a valid expression by typing more. */
  | { state: 'incomplete'; message: string }
  | { state: 'invalid'; message: string; field?: FieldId }
  /** `@reboot`: runs when cron starts, with no schedule. */
  | { state: 'reboot'; command?: string }
  | {
      state: 'valid';
      schedule: Schedule;
      /** The five fields as typed, or those a shortcut stands for. */
      fields: string[];
      shortcut?: string;
      /** The rest of a crontab line after the schedule. */
      command?: string;
    };

const NON_STANDARD = 'L, W, # and ? come from other schedulers, such as Quartz, and are not standard cron.';

/** Characters that only make sense in a time field, used to tell a sixth field from the start of a command. */
const TIME_FIELD = /^[\d*,/\-?#LW]+$/i;

/** The last characters of a part that is still being typed. */
const UNFINISHED = /[-,/]$/;

function names(spec: FieldSpec): string {
  return spec.names ? `, or a name such as ${spec.names[1]}` : '';
}

function rangeText(spec: FieldSpec): string {
  const plural = spec.id === 'dayOfMonth' ? 'Days of the month' : spec.id === 'dayOfWeek' ? 'Days of the week' : `${spec.label}s`;
  const extra = spec.id === 'dayOfWeek' ? ', where 0 and 7 are both Sunday' : '';
  return `${plural} go from ${spec.min} to ${spec.max}${extra}.`;
}

class FieldError extends Error {}

/** A number or name in a field. */
function readValue(text: string, spec: FieldSpec): number {
  if (/^\d+$/.test(text)) {
    const value = Number(text);
    if (value < spec.min || value > spec.max) throw new FieldError(`${value} is out of range. ${rangeText(spec)}`);
    return value;
  }
  const index = spec.names?.indexOf(text.toLowerCase()) ?? -1;
  if (index >= 0) return spec.min + index;
  if (text === '') throw new FieldError('a value is missing.');
  if (spec.names && /^[a-z]+$/i.test(text)) {
    throw new FieldError(`"${text}" is not a ${spec.id === 'month' ? 'month' : 'day'} name. Use the first three letters, such as ${spec.names[1]}.`);
  }
  throw new FieldError(`"${text}" is not a number${names(spec)}.`);
}

function readStep(text: string, spec: FieldSpec): number {
  if (!/^\d+$/.test(text)) {
    throw new FieldError(text === '' ? 'a step is missing after /.' : `the step "${text}" is not a whole number.`);
  }
  const step = Number(text);
  if (step < 1 || step > spec.max) throw new FieldError(`a step of ${step} is not allowed. Steps go from 1 to ${spec.max}.`);
  return step;
}

function readPart(text: string, spec: FieldSpec): Part {
  if (/[?#]/.test(text) || /^(L|LW|\d+[LW]|[a-z]{3}L)$/i.test(text)) throw new FieldError(NON_STANDARD);
  const slash = text.indexOf('/');
  const base = slash < 0 ? text : text.slice(0, slash);
  const step = slash < 0 ? 1 : readStep(text.slice(slash + 1), spec);
  if (base === '*') return { kind: 'range', from: spec.min, to: spec.max, step, all: true };
  const dash = base.indexOf('-');
  if (dash < 0) {
    const value = readValue(base, spec);
    if (slash >= 0) {
      throw new FieldError(`a step needs a range or *, as in ${value}-${spec.max}/${step} or */${step}.`);
    }
    return { kind: 'value', value };
  }
  const from = readValue(base.slice(0, dash), spec);
  const to = readValue(base.slice(dash + 1), spec);
  if (from > to) throw new FieldError(`the range ${base} goes backwards. Write the smaller value first.`);
  return { kind: 'range', from, to, step, all: false };
}

function readField(text: string, spec: FieldSpec): Field {
  const parts = text.split(',').map((part) => readPart(part, spec));
  const size = spec.id === 'dayOfWeek' ? 7 : spec.max + 1;
  const values: boolean[] = Array(size).fill(false);
  for (const part of parts) {
    if (part.kind === 'value') {
      values[part.value % size] = true;
    } else {
      for (let value = part.from; value <= part.to; value += part.step) values[value % size] = true;
    }
  }
  return { text, parts, values, star: text.startsWith('*') };
}

function readSchedule(fields: string[], last: boolean): ParsedCron {
  const schedule = {} as Schedule;
  for (let index = 0; index < FIELDS.length; index++) {
    const spec = FIELDS[index];
    const text = fields[index];
    try {
      schedule[spec.id] = readField(text, spec);
    } catch (error) {
      if (!(error instanceof FieldError)) throw error;
      if (last && index === FIELDS.length - 1 && UNFINISHED.test(text)) {
        return { state: 'incomplete', message: `${spec.label}: finish the value after "${text.slice(-1)}".` };
      }
      return { state: 'invalid', message: `${spec.label}: ${error.message}`, field: spec.id };
    }
  }
  return { state: 'valid', schedule, fields };
}

/** Field names in a list: `hour, day of month and month`. */
function fieldList(specs: readonly FieldSpec[]): string {
  const words = specs.map((spec) => spec.label.toLowerCase());
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * Reads a cron expression: five fields, or an `@` shortcut, optionally followed by the command as on a crontab line.
 */
export function parseCron(input: string): ParsedCron {
  const text = input.trim();
  if (text === '') return { state: 'empty' };
  const words = text.split(/\s+/);
  const typingMore = !/\s$/.test(input);

  if (words[0].startsWith('@')) {
    const name = words[0].toLowerCase();
    const command = words.length > 1 ? text.slice(text.indexOf(words[1], words[0].length)) : undefined;
    if (name === '@reboot') return { state: 'reboot', command };
    const shortcut = SHORTCUTS.find((candidate) => candidate.name === name);
    if (shortcut) {
      const fields = shortcut.expression.split(' ');
      const result = readSchedule(fields, false);
      return result.state === 'valid' ? { ...result, shortcut: shortcut.name, command } : result;
    }
    const known = [...SHORTCUTS.map((candidate) => candidate.name), '@reboot'];
    if (words.length === 1 && typingMore && known.some((candidate) => candidate.startsWith(name))) {
      return { state: 'incomplete', message: 'Finish the shortcut, such as @daily.' };
    }
    return { state: 'invalid', message: `${words[0]} is not a cron shortcut. Cron knows ${known.join(', ')}.` };
  }

  if (words.length < FIELDS.length) {
    const missing = FIELDS.slice(words.length);
    return { state: 'incomplete', message: `Type the ${fieldList(missing)} field${missing.length > 1 ? 's' : ''}.` };
  }

  let command: string | undefined;
  if (words.length > FIELDS.length) {
    if (TIME_FIELD.test(words[FIELDS.length])) {
      return {
        state: 'invalid',
        message: `Standard cron has five fields: minute, hour, day of month, month and day of week. A sixth field for seconds or years is not standard cron.`,
      };
    }
    // As on a crontab line, everything after the fifth field is the command.
    let rest = text;
    for (let index = 0; index < FIELDS.length; index++) rest = rest.slice(rest.indexOf(words[index]) + words[index].length);
    command = rest.trim();
  }

  const result = readSchedule(words.slice(0, FIELDS.length), typingMore && command === undefined);
  return result.state === 'valid' && command !== undefined ? { ...result, command } : result;
}
