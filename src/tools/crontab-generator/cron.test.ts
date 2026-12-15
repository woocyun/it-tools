import { type FieldId, parseCron } from './cron';

/** The values a field of an expression allows. */
const valuesOf = (input: string, field: FieldId) => {
  const result = parseCron(input);
  if (result.state !== 'valid') throw new Error(`${input}: ${result.state}`);
  return result.schedule[field].values.flatMap((on, value) => (on ? [value] : []));
};

const messageOf = (input: string) => {
  const result = parseCron(input);
  return result.state === 'invalid' || result.state === 'incomplete' ? result.message : result.state;
};

describe('parseCron', () => {
  it('reads *, single values, lists and ranges', () => {
    expect(valuesOf('* * * * *', 'hour')).toHaveLength(24);
    expect(valuesOf('5 * * * *', 'minute')).toEqual([5]);
    expect(valuesOf('0,15,45 * * * *', 'minute')).toEqual([0, 15, 45]);
    expect(valuesOf('0 9-11 * * *', 'hour')).toEqual([9, 10, 11]);
    expect(valuesOf('0 0 1,10-12 * *', 'dayOfMonth')).toEqual([1, 10, 11, 12]);
  });

  it('reads steps from * and from ranges', () => {
    expect(valuesOf('*/15 * * * *', 'minute')).toEqual([0, 15, 30, 45]);
    expect(valuesOf('1-30/5 * * * *', 'minute')).toEqual([1, 6, 11, 16, 21, 26]);
    expect(valuesOf('0 0 */10 * *', 'dayOfMonth')).toEqual([1, 11, 21, 31]);
    expect(valuesOf('0 0 1 */4 *', 'month')).toEqual([1, 5, 9]);
  });

  it('reads month and weekday names in any case, also in ranges', () => {
    expect(valuesOf('0 0 1 jan,JUL *', 'month')).toEqual([1, 7]);
    expect(valuesOf('0 0 * * Mon-fri', 'dayOfWeek')).toEqual([1, 2, 3, 4, 5]);
    expect(valuesOf('0 0 * * sun', 'dayOfWeek')).toEqual([0]);
  });

  it('counts both 0 and 7 as Sunday', () => {
    expect(valuesOf('0 0 * * 7', 'dayOfWeek')).toEqual([0]);
    expect(valuesOf('0 0 * * 5-7', 'dayOfWeek')).toEqual([0, 5, 6]);
    expect(valuesOf('0 0 * * *', 'dayOfWeek')).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('notes whether a field starts with *', () => {
    const result = parseCron('0 0 */2 * 1');
    if (result.state !== 'valid') throw new Error(result.state);
    expect(result.schedule.dayOfMonth.star).toBe(true);
    expect(result.schedule.dayOfWeek.star).toBe(false);
  });

  it('accepts tabs and extra spaces', () => {
    expect(parseCron('  0\t9  *  * 1-5 ')).toMatchObject({ state: 'valid', fields: ['0', '9', '*', '*', '1-5'] });
  });

  it('reads the shortcuts', () => {
    expect(parseCron('@yearly')).toMatchObject({ state: 'valid', shortcut: '@yearly', fields: ['0', '0', '1', '1', '*'] });
    expect(parseCron('@annually')).toMatchObject({ fields: ['0', '0', '1', '1', '*'] });
    expect(parseCron('@monthly')).toMatchObject({ fields: ['0', '0', '1', '*', '*'] });
    expect(parseCron('@weekly')).toMatchObject({ fields: ['0', '0', '*', '*', '0'] });
    expect(parseCron('@daily')).toMatchObject({ fields: ['0', '0', '*', '*', '*'] });
    expect(parseCron('@midnight')).toMatchObject({ fields: ['0', '0', '*', '*', '*'] });
    expect(parseCron('@HOURLY')).toMatchObject({ fields: ['0', '*', '*', '*', '*'] });
    expect(parseCron('@reboot')).toEqual({ state: 'reboot' });
  });

  it('keeps the command of a crontab line', () => {
    expect(parseCron('30 2 * * * /usr/bin/backup  --all')).toMatchObject({
      state: 'valid',
      command: '/usr/bin/backup  --all',
    });
    expect(parseCron('@daily run-report')).toMatchObject({ state: 'valid', command: 'run-report' });
    expect(parseCron('@reboot start-agent')).toEqual({ state: 'reboot', command: 'start-agent' });
  });

  it('names the field and the problem', () => {
    expect(parseCron('60 * * * *')).toEqual({
      state: 'invalid',
      field: 'minute',
      message: 'Minute: 60 is out of range. Minutes go from 0 to 59.',
    });
    expect(messageOf('0 24 * * *')).toBe('Hour: 24 is out of range. Hours go from 0 to 23.');
    expect(messageOf('0 0 0 * *')).toBe('Day of month: 0 is out of range. Days of the month go from 1 to 31.');
    expect(messageOf('0 0 * 13 *')).toBe('Month: 13 is out of range. Months go from 1 to 12.');
    expect(messageOf('0 0 * * 8')).toBe(
      'Day of week: 8 is out of range. Days of the week go from 0 to 7, where 0 and 7 are both Sunday.',
    );
    expect(messageOf('*/0 * * * *')).toBe('Minute: a step of 0 is not allowed. Steps go from 1 to 59.');
    expect(messageOf('0 */24 * * *')).toBe('Hour: a step of 24 is not allowed. Steps go from 1 to 23.');
    expect(messageOf('*/x * * * *')).toBe('Minute: the step "x" is not a whole number.');
    expect(messageOf('5/15 * * * *')).toBe('Minute: a step needs a range or *, as in 5-59/15 or */15.');
    expect(messageOf('0 0 * * fri-mon')).toBe('Day of week: the range fri-mon goes backwards. Write the smaller value first.');
    expect(messageOf('0 0 * * monday')).toBe(
      'Day of week: "monday" is not a day name. Use the first three letters, such as mon.',
    );
    expect(messageOf('0 0 jan * *')).toBe('Day of month: "jan" is not a number.');
    expect(messageOf('0 0 1 1.5 *')).toBe('Month: "1.5" is not a number, or a name such as feb.');
    expect(messageOf('0,,5 * * * *')).toBe('Minute: a value is missing.');
    expect(messageOf('0 9- * * *')).toBe('Hour: a value is missing.');
  });

  it('says that seconds, L, W, # and ? are not standard cron', () => {
    const nonStandard = 'L, W, # and ? come from other schedulers, such as Quartz, and are not standard cron.';
    expect(messageOf('0 0 ? * MON')).toBe(`Day of month: ${nonStandard}`);
    expect(messageOf('0 0 L * *')).toBe(`Day of month: ${nonStandard}`);
    expect(messageOf('0 0 15W * *')).toBe(`Day of month: ${nonStandard}`);
    expect(messageOf('0 0 * * 5L')).toBe(`Day of week: ${nonStandard}`);
    expect(messageOf('0 0 * * MON#2')).toBe(`Day of week: ${nonStandard}`);
    expect(messageOf('0 0 * * friL')).toBe(`Day of week: ${nonStandard}`);
    expect(messageOf('0 0 12 * * ?')).toMatch(/^Standard cron has five fields/);
    expect(messageOf('*/10 * * * * *')).toMatch(/A sixth field for seconds or years is not standard cron\.$/);
    // Month names that contain the letters still read as names.
    expect(valuesOf('0 0 * jul *', 'month')).toEqual([7]);
    expect(valuesOf('0 0 * * wed', 'dayOfWeek')).toEqual([3]);
  });

  it('reads unfinished input as incomplete', () => {
    expect(parseCron('')).toEqual({ state: 'empty' });
    expect(parseCron('   ')).toEqual({ state: 'empty' });
    expect(parseCron('0 9')).toEqual({ state: 'incomplete', message: 'Type the day of month, month and day of week fields.' });
    expect(messageOf('0 9 * *')).toBe('Type the day of week field.');
    expect(messageOf('0 9 * * 1-')).toBe('Day of week: finish the value after "-".');
    expect(messageOf('0 9 * * 1,')).toBe('Day of week: finish the value after ",".');
    expect(messageOf('0 9 * * */')).toBe('Day of week: finish the value after "/".');
    expect(messageOf('@we')).toBe('Finish the shortcut, such as @daily.');
  });

  it('reads input that cannot be finished as invalid', () => {
    // Followed by a space, the last field is done.
    expect(parseCron('0 9 * * 1- ').state).toBe('invalid');
    expect(messageOf('@sometimes')).toBe(
      '@sometimes is not a cron shortcut. Cron knows @yearly, @annually, @monthly, @weekly, @daily, @midnight, @hourly, @reboot.',
    );
  });
});
