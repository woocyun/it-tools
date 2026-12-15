import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { Stepper } from '@/components/stepper';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { daysInMonth, isoWeekday, MS_PER_SECOND, pad } from '@/date/calendar';
import { deviceTimeZone } from '@/date/device-zone';
import { toZoned, type TimeZone } from '@/date/zone';
import { monoFont, useTheme } from '@/theme';

import {
  buildExpression,
  type BuilderChoices,
  choicesUsed,
  DEFAULT_CHOICES,
  FREQUENCIES,
  type Frequency,
  INTERVALS,
  PRESETS,
  WEEKDAY_CHOICES,
} from './builder';
import { FIELDS, parseCron } from './cron';
import { describeSchedule, MONTHS } from './describe';
import { type Adjustment, nextRuns, type Run } from './next-runs';

/** How often the next runs are worked out again while the screen is open. */
const REFRESH_MS = 15 * MS_PER_SECOND;

const SHORT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const ADJUSTMENT_NOTES: Record<Adjustment, string> = {
  skipped: 'The clocks go forward past this time, so it runs at the moment they change.',
  first: 'This time happens twice as the clocks go back. It runs the first time only.',
  both: 'This time happens twice as the clocks go back. It runs both times.',
};

const INTERVAL_OPTIONS = INTERVALS.map((minutes) => ({
  value: String(minutes),
  label: minutes === 1 ? '1 minute' : `${minutes} minutes`,
}));

const MONTH_OPTIONS = MONTHS.map((name, index) => ({ value: String(index + 1), label: name }));

/** A run as `Tue 15 Dec 2026` and `09:30` in the zone. */
function formatRun(ms: number, zone: TimeZone): { date: string; time: string } {
  const { year, month, day, hour, minute } = toZoned(ms, zone);
  const weekday = SHORT_WEEKDAYS[isoWeekday(year, month, day) - 1];
  return { date: `${weekday} ${day} ${MONTHS[month - 1].slice(0, 3)} ${year}`, time: `${pad(hour)}:${pad(minute)}` };
}

function RunRow({ run, zone }: { run: Run; zone: TimeZone }) {
  const colors = useTheme();
  const { date, time } = formatRun(run.ms, zone);
  return (
    <View accessible style={styles.run}>
      <View style={styles.runLine}>
        <Text style={[styles.runDate, { color: colors.text }]}>{date}</Text>
        <Text style={[styles.runTime, { color: colors.text }]}>{time}</Text>
      </View>
      {run.adjustment ? (
        <Text style={[styles.small, { color: colors.textSecondary }]}>{ADJUSTMENT_NOTES[run.adjustment]}</Text>
      ) : null}
    </View>
  );
}

export function CrontabGeneratorScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [choices, setChoices] = useState<BuilderChoices>(DEFAULT_CHOICES);
  const [zone] = useState(deviceTimeZone);
  const [now, setNow] = useState(() => Date.now());
  const { copiedKey, copy } = useCopy();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  const parsed = useMemo(() => parseCron(input), [input]);
  const schedule = parsed.state === 'valid' ? parsed.schedule : null;
  const description = useMemo(() => (schedule ? describeSchedule(schedule) : null), [schedule]);
  // Runs fall on whole minutes, so the list only changes when the minute does.
  const minute = Math.floor(now / 60_000);
  const next = useMemo(() => (schedule ? nextRuns(schedule, minute * 60_000 + 59_999, zone) : null), [schedule, minute, zone]);

  const typed = input.trim().split(/\s+/);
  const tokens = parsed.state === 'valid' ? parsed.fields : typed[0]?.startsWith('@') ? [] : typed;
  const badField = parsed.state === 'invalid' ? parsed.field : undefined;

  function choose(change: Partial<BuilderChoices>) {
    const updated = { ...choices, ...change };
    updated.day = Math.min(updated.day, updated.frequency === 'yearly' ? daysInMonth(2000, updated.month) : 31);
    setChoices(updated);
    setInput(buildExpression(updated));
  }

  const used = choicesUsed(choices.frequency);
  const expression = parsed.state === 'valid' ? (parsed.shortcut ?? parsed.fields.join(' ')) : null;

  const describeNotes = [
    ...(parsed.state === 'valid' && parsed.shortcut
      ? [`${parsed.shortcut} stands for ${parsed.fields.join(' ')}.`]
      : []),
    ...(description?.notes ?? []),
    ...(parsed.state === 'valid' && parsed.command ? [`Everything after the schedule is the command: ${parsed.command}`] : []),
  ];

  return (
    <Screen>
      <View style={styles.group}>
        <Section title="Cron expression">
          <TextInput
            accessibilityLabel="Cron expression"
            value={input}
            onChangeText={setInput}
            placeholder="Such as 30 9 * * 1-5"
            placeholderTextColor={colors.textSecondary}
            returnKeyType="done"
            {...literalTextInput}
            style={[styles.input, { color: colors.text }]}
          />
          <View style={styles.legend}>
            {FIELDS.map((spec, index) => {
              const bad = badField === spec.id;
              const token = tokens[index] ?? '';
              return (
                <View
                  key={spec.id}
                  accessible
                  accessibilityLabel={`${spec.label}: ${token || 'not typed'}${bad ? ', has a problem' : ''}`}
                  style={styles.column}>
                  <Text
                    numberOfLines={1}
                    style={[styles.token, { color: bad ? colors.danger : token ? colors.text : colors.textSecondary }]}>
                    {token || '–'}
                  </Text>
                  <Text style={[styles.fieldName, { color: bad ? colors.danger : colors.textSecondary }]}>
                    {spec.label.toLowerCase()}
                  </Text>
                </View>
              );
            })}
          </View>
        </Section>
        {parsed.state === 'invalid' ? <SectionFooter danger>{parsed.message}</SectionFooter> : null}
        {parsed.state === 'incomplete' ? <SectionFooter>{parsed.message}</SectionFooter> : null}
        {parsed.state === 'empty' ? (
          <SectionFooter>
            Five fields, as Vixie cron and cronie read them: minute, hour, day of month, month and day of week. Lists,
            ranges, steps, names such as jan and mon, and shortcuts such as @daily work.
          </SectionFooter>
        ) : null}
      </View>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>

      {parsed.state === 'reboot' ? (
        <Section title="Schedule" footer="@reboot has no schedule, so there are no next runs.">
          <Text style={[styles.summary, { color: colors.text }]}>Once, when cron starts, usually as the system boots</Text>
        </Section>
      ) : null}

      {description && expression ? (
        <Section title="Schedule" footer={describeNotes.length > 0 ? describeNotes.join(' ') : undefined}>
          <Text selectable style={[styles.summary, { color: colors.text }]}>
            {description.summary}
          </Text>
          <ValueRow
            label="Expression"
            value={expression}
            copied={copiedKey === 'expression'}
            onCopy={() => copy('expression', expression)}
          />
        </Section>
      ) : null}

      {next ? (
        <Section
          title="Next runs"
          footer={next.never ? undefined : `In this device’s time zone, ${zone.name}.`}>
          {next.never ? (
            <Text style={[styles.summary, { color: colors.text }]}>{next.reason}</Text>
          ) : (
            next.runs.map((run) => <RunRow key={run.ms} run={run} zone={zone} />)
          )}
        </Section>
      ) : null}

      <Section title="Presets">
        {PRESETS.map((preset) => (
          <Pressable
            key={preset.expression}
            accessibilityRole="button"
            accessibilityLabel={`${preset.label}, ${preset.expression}`}
            accessibilityHint="Puts the expression in the field"
            onPress={() => setInput(preset.expression)}
            style={({ pressed }) => [styles.preset, pressed && { backgroundColor: colors.separator }]}>
            <Text style={[styles.presetLabel, { color: colors.text }]}>{preset.label}</Text>
            <Text style={[styles.presetValue, { color: colors.textSecondary }]}>{preset.expression}</Text>
          </Pressable>
        ))}
      </Section>

      <Section title="Builder" footer="Changing a choice here replaces the expression above.">
        <OptionRow label="Repeat">
          <MenuButton
            label="Repeat"
            options={FREQUENCIES}
            value={choices.frequency}
            onChange={(frequency: Frequency) => choose({ frequency })}
          />
        </OptionRow>
        {used.includes('interval') ? (
          <OptionRow label="Every">
            <MenuButton
              label="Every"
              options={INTERVAL_OPTIONS}
              value={String(choices.interval)}
              onChange={(value) => choose({ interval: Number(value) })}
            />
          </OptionRow>
        ) : null}
        {used.includes('weekdays') ? (
          <OptionRow label="On">
            <MenuButton
              label="On"
              options={WEEKDAY_CHOICES}
              value={choices.weekdays}
              onChange={(weekdays) => choose({ weekdays })}
            />
          </OptionRow>
        ) : null}
        {used.includes('month') ? (
          <OptionRow label="Month">
            <MenuButton
              label="Month"
              options={MONTH_OPTIONS}
              value={String(choices.month)}
              onChange={(value) => choose({ month: Number(value) })}
            />
          </OptionRow>
        ) : null}
        {used.includes('day') ? (
          <OptionRow label="Day of month">
            <Stepper
              label="Day of month"
              value={choices.day}
              min={1}
              max={choices.frequency === 'yearly' ? daysInMonth(2000, choices.month) : 31}
              onChange={(day) => choose({ day })}
            />
          </OptionRow>
        ) : null}
        {used.includes('hour') ? (
          <OptionRow label="Hour">
            <Stepper label="Hour" value={choices.hour} min={0} max={23} onChange={(hour) => choose({ hour })} />
          </OptionRow>
        ) : null}
        {used.includes('minute') ? (
          <OptionRow label="Minute">
            <Stepper label="Minute" value={choices.minute} min={0} max={59} onChange={(value) => choose({ minute: value })} />
          </OptionRow>
        ) : null}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 8,
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 18,
  },
  legend: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  token: {
    fontFamily: monoFont,
    fontSize: 15,
    fontWeight: '600',
  },
  fieldName: {
    fontSize: 11,
    lineHeight: 13,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
  },
  summary: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 17,
    lineHeight: 23,
  },
  run: {
    justifyContent: 'center',
    gap: 2,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  runLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  runDate: {
    fontSize: 16,
  },
  runTime: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
  },
  preset: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  presetLabel: {
    flexShrink: 1,
    fontSize: 16,
  },
  presetValue: {
    fontFamily: monoFont,
    fontSize: 14,
  },
});
