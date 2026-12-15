import { buildExpression, choicesUsed, DEFAULT_CHOICES, FREQUENCIES, PRESETS, WEEKDAY_CHOICES } from './builder';
import { parseCron } from './cron';

describe('buildExpression', () => {
  it('writes an expression for each frequency', () => {
    const choices = { ...DEFAULT_CHOICES, minute: 30, hour: 9, weekdays: '1-5', day: 15, month: 6, interval: 10 };
    expect(buildExpression({ ...choices, frequency: 'minutes' })).toBe('*/10 * * * *');
    expect(buildExpression({ ...choices, frequency: 'minutes', interval: 1 })).toBe('* * * * *');
    expect(buildExpression({ ...choices, frequency: 'hourly' })).toBe('30 * * * *');
    expect(buildExpression({ ...choices, frequency: 'daily' })).toBe('30 9 * * *');
    expect(buildExpression({ ...choices, frequency: 'weekly' })).toBe('30 9 * * 1-5');
    expect(buildExpression({ ...choices, frequency: 'monthly' })).toBe('30 9 15 * *');
    expect(buildExpression({ ...choices, frequency: 'yearly' })).toBe('30 9 15 6 *');
  });

  it('writes only valid expressions', () => {
    for (const { value: frequency } of FREQUENCIES) {
      for (const { value: weekdays } of WEEKDAY_CHOICES) {
        expect(parseCron(buildExpression({ ...DEFAULT_CHOICES, frequency, weekdays })).state).toBe('valid');
      }
      expect(choicesUsed(frequency).length).toBeGreaterThan(0);
    }
  });
});

describe('PRESETS', () => {
  it('are valid', () => {
    for (const preset of PRESETS) expect(parseCron(preset.expression).state).toBe('valid');
  });
});
