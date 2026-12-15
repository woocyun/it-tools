/** Common schedules to start from. */
export const PRESETS: readonly { label: string; expression: string }[] = [
  { label: 'Every minute', expression: '* * * * *' },
  { label: 'Every 5 minutes', expression: '*/5 * * * *' },
  { label: 'Every hour', expression: '0 * * * *' },
  { label: 'Every day at midnight', expression: '0 0 * * *' },
  { label: 'Weekdays at 09:00', expression: '0 9 * * 1-5' },
  { label: 'Every Sunday at midnight', expression: '0 0 * * 0' },
  { label: 'First of the month at midnight', expression: '0 0 1 * *' },
];

export type Frequency = 'minutes' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export const FREQUENCIES: readonly { value: Frequency; label: string }[] = [
  { value: 'minutes', label: 'Every few minutes' },
  { value: 'hourly', label: 'Every hour' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
];

/** Intervals that divide an hour evenly, so the runs are the same every hour. */
export const INTERVALS = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30] as const;

/** Day-of-week fields the builder offers. */
export const WEEKDAY_CHOICES: readonly { value: string; label: string }[] = [
  { value: '1-5', label: 'Monday to Friday' },
  { value: '0,6', label: 'Saturday and Sunday' },
  { value: '1', label: 'Monday' },
  { value: '2', label: 'Tuesday' },
  { value: '3', label: 'Wednesday' },
  { value: '4', label: 'Thursday' },
  { value: '5', label: 'Friday' },
  { value: '6', label: 'Saturday' },
  { value: '0', label: 'Sunday' },
];

export type BuilderChoices = {
  frequency: Frequency;
  /** Minutes between runs, for `minutes`. */
  interval: number;
  minute: number;
  hour: number;
  /** A day-of-week field from `WEEKDAY_CHOICES`, for `weekly`. */
  weekdays: string;
  /** For `monthly` and `yearly`. */
  day: number;
  /** 1 to 12, for `yearly`. */
  month: number;
};

export const DEFAULT_CHOICES: BuilderChoices = {
  frequency: 'daily',
  interval: 5,
  minute: 0,
  hour: 9,
  weekdays: '1-5',
  day: 1,
  month: 1,
};

/** Which choices a frequency uses, so the builder shows only those. */
export function choicesUsed(frequency: Frequency): (keyof BuilderChoices)[] {
  switch (frequency) {
    case 'minutes':
      return ['interval'];
    case 'hourly':
      return ['minute'];
    case 'daily':
      return ['hour', 'minute'];
    case 'weekly':
      return ['weekdays', 'hour', 'minute'];
    case 'monthly':
      return ['day', 'hour', 'minute'];
    case 'yearly':
      return ['month', 'day', 'hour', 'minute'];
  }
}

/** The cron expression for the builder's choices. */
export function buildExpression(choices: BuilderChoices): string {
  const { minute, hour, weekdays, day, month, interval } = choices;
  switch (choices.frequency) {
    case 'minutes':
      return interval === 1 ? '* * * * *' : `*/${interval} * * * *`;
    case 'hourly':
      return `${minute} * * * *`;
    case 'daily':
      return `${minute} ${hour} * * *`;
    case 'weekly':
      return `${minute} ${hour} * * ${weekdays}`;
    case 'monthly':
      return `${minute} ${hour} ${day} * *`;
    case 'yearly':
      return `${minute} ${hour} ${day} ${month} *`;
  }
}
