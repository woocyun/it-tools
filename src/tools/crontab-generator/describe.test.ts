import { parseCron } from './cron';
import { describeSchedule, joinList, ordinal } from './describe';

const describeCron = (input: string) => {
  const result = parseCron(input);
  if (result.state !== 'valid') throw new Error(`${input}: ${result.state}`);
  return describeSchedule(result.schedule);
};

const summary = (input: string) => describeCron(input).summary;

const EITHER =
  'When both the day of the month and the day of the week are restricted, cron runs on days that match either one, not only on days that match both.';
const SKIPPED_DAYS =
  'Cron skips a day that a month does not have, such as the 31st in April, rather than moving it to the last day of the month.';

describe('describeSchedule', () => {
  it('describes times of day by the clock', () => {
    expect(summary('30 9 * * 1-5')).toBe('At 09:30 on every day from Monday through Friday');
    expect(summary('0 0 * * *')).toBe('At 00:00');
    expect(summary('0,30 9,17 * * *')).toBe('At 09:00, 09:30, 17:00 and 17:30');
  });

  it('describes repeating minutes and hours', () => {
    expect(summary('* * * * *')).toBe('Every minute');
    expect(summary('*/5 * * * *')).toBe('Every 5 minutes');
    expect(summary('0 * * * *')).toBe('At minute 0 past every hour');
    expect(summary('0 */2 * * *')).toBe('At minute 0 past every 2 hours');
    expect(summary('*/15 9-17 * * *')).toBe('Every 15 minutes past every hour from 9 through 17');
    expect(summary('* 9 * * *')).toBe('Every minute past hour 9');
    expect(summary('0,30 8-10 * * *')).toBe('At minutes 0 and 30 past every hour from 8 through 10');
    expect(summary('5-10 * * * *')).toBe('Every minute from 5 through 10 past every hour');
    expect(summary('1-30/5 0 * * *')).toBe('Every 5 minutes from 1 through 30 past hour 0');
    expect(summary('0 1,2,3,4,5,6,7 * * *')).toBe('At minute 0 past hours 1, 2, 3, 4, 5, 6 and 7');
  });

  it('describes days of the month, months and days of the week', () => {
    expect(summary('0 0 1 1 *')).toBe('At 00:00 on day 1 of the month in January');
    expect(summary('0 0 1,15 * *')).toBe('At 00:00 on days 1 and 15 of the month');
    expect(summary('0 0 1-7 * *')).toBe('At 00:00 on every day of the month from 1 through 7');
    expect(summary('0 0 */2 * *')).toBe('At 00:00 on every 2nd day of the month');
    expect(summary('0 0 1-15/3 * *')).toBe('At 00:00 on every 3rd day of the month from 1 through 15');
    expect(summary('0 0 * jul,aug *')).toBe('At 00:00 in July and August');
    expect(summary('0 0 1 */3 *')).toBe('At 00:00 on day 1 of the month in every 3rd month');
    expect(summary('0 0 1 mar-jun *')).toBe('At 00:00 on day 1 of the month in every month from March through June');
    expect(summary('0 0 1 1-6/2 *')).toBe('At 00:00 on day 1 of the month in every 2nd month from January through June');
    expect(summary('0 0 * * 0')).toBe('At 00:00 on Sunday');
    expect(summary('0 0 * * 7')).toBe('At 00:00 on Sunday');
    expect(summary('0 0 * * sat,sun')).toBe('At 00:00 on Saturday and Sunday');
    expect(summary('0 0 * * */2')).toBe('At 00:00 on every 2nd day of the week');
    expect(summary('0 0 * * 1-5/2')).toBe('At 00:00 on every 2nd day of the week from Monday through Friday');
  });

  it('says when either the day of the month or the day of the week is enough', () => {
    expect(describeCron('0 0 1 * mon')).toEqual({
      summary: 'At 00:00 on day 1 of the month or on Monday',
      notes: [EITHER],
    });
    expect(describeCron('0 0 1-7 * 1').notes).toEqual([EITHER]);
  });

  it('says when a field starting with * makes both needed', () => {
    expect(describeCron('0 0 */2 * mon')).toEqual({
      summary: 'At 00:00 on every 2nd day of the month, if that day is a Monday',
      notes: [
        'Because the day-of-month field starts with *, cron runs only on days that match both the day of the month and the day of the week.',
      ],
    });
    expect(describeCron('0 0 1,15 * */3')).toEqual({
      summary: 'At 00:00 on days 1 and 15 of the month, if that day is a Sunday, Wednesday or Saturday',
      notes: [
        'Because the day-of-week field starts with *, cron runs only on days that match both the day of the month and the day of the week.',
      ],
    });
  });

  it('says when days do not exist in every month', () => {
    expect(describeCron('0 0 31 * *').notes).toEqual([SKIPPED_DAYS]);
    expect(describeCron('0 0 29 2 *').notes).toEqual(['29 February comes only in leap years.']);
    expect(describeCron('0 0 1,31 * *').notes).toEqual([SKIPPED_DAYS]);
    expect(describeCron('0 0 29,30 * *').notes).toEqual([SKIPPED_DAYS, '29 February comes only in leap years.']);
    expect(describeCron('0 0 30 1,3 *').notes).toEqual([]);
    // Never runs: the next runs say so.
    expect(describeCron('0 0 30 2 *').notes).toEqual([]);
  });
});

describe('words', () => {
  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '31st',
    ]);
  });

  it('joins lists', () => {
    expect(joinList([])).toBe('');
    expect(joinList(['a'])).toBe('a');
    expect(joinList(['a', 'b'])).toBe('a and b');
    expect(joinList(['a', 'b', 'c'], 'or')).toBe('a, b or c');
  });
});
