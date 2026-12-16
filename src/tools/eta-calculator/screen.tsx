import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceTimeZone } from '@/date/device-zone';
import { formatOffset, type TimeZone } from '@/date/zone';
import type { Decimal } from '@/decimal/decimal';
import { monoFont, useTheme } from '@/theme';

import {
  type ByteBase,
  byteSymbol,
  estimate,
  formatElapsedInput,
  formatStartInput,
  isByteUnit,
  type RatePeriod,
  readAmount,
  readDuration,
  type Reading,
  readStartTime,
  type Timing,
  unitSymbol,
  type Work,
  type WorkUnit,
  WORK_UNITS,
} from './eta';

type Mode = 'elapsed' | 'start' | 'rate';

const MODES: readonly { value: Mode; label: string }[] = [
  { value: 'elapsed', label: 'Elapsed' },
  { value: 'start', label: 'Start' },
  { value: 'rate', label: 'Rate' },
];

const BASES: readonly { value: `${ByteBase}`; label: string }[] = [
  { value: '1000', label: '1000' },
  { value: '1024', label: '1024' },
];

const PERIODS: readonly { value: RatePeriod; label: string }[] = [
  { value: 'second', label: 'per second' },
  { value: 'minute', label: 'per minute' },
  { value: 'hour', label: 'per hour' },
];

const HUNDRED: Decimal = { digits: 100n, scale: 0 };

/** The footer for a section's inputs: the first error, else the first hint, else the note or the default text. */
function footerFor(readings: Reading<unknown>[], fallback?: string) {
  const invalid = readings.find((reading) => reading.state === 'invalid');
  if (invalid) return <SectionFooter danger>{invalid.error}</SectionFooter>;
  const incomplete = readings.find((reading) => reading.state === 'incomplete');
  if (incomplete) return <SectionFooter>{incomplete.hint}</SectionFooter>;
  const notes = readings.flatMap((reading) => (reading.state === 'valid' && reading.note ? [reading.note] : []));
  const text = [...notes, fallback].filter(Boolean).join(' ');
  return text ? <SectionFooter>{text}</SectionFooter> : undefined;
}

/** The current time, updated every second. */
function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function ProgressBar({ permille }: { permille: number }) {
  const colors = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Progress"
      accessibilityValue={{ min: 0, max: 100, now: Math.floor(permille / 10) }}
      style={styles.barRow}>
      <View style={[styles.track, { backgroundColor: colors.control }]}>
        <View style={[styles.fill, { width: `${permille / 10}%`, backgroundColor: colors.accentFill }]} />
      </View>
    </View>
  );
}

/** The results. They hold the clock, so that only they re-render as it ticks. */
function Results({ work, timing, zone }: { work: Work; timing: Timing; zone: TimeZone }) {
  const colors = useTheme();
  const now = useNow();
  const { copiedKey, copy } = useCopy();
  const result = estimate(work, timing, now, zone);

  if (result.state === 'invalid') {
    return (
      <Section title="Estimate">
        <Text style={[styles.message, { color: colors.danger }]}>{result.error}</Text>
      </Section>
    );
  }

  function row(key: string, label: string, value: string | null) {
    if (value === null) return null;
    return <ValueRow key={key} label={label} value={value} copied={copiedKey === key} onCopy={() => copy(key, value)} />;
  }

  const zoneNote =
    result.finishMs === null
      ? null
      : `The finish is in this device's time zone, ${zone.name} (UTC${formatOffset(zone.offsetAt(result.finishMs))} then).`;
  // Without a known rate, the rate is the average up to now, so it falls as time passes unless Done is updated.
  const current = timing.kind === 'rate' ? null : 'Keep Done up to date as the job goes on.';
  const footer = [result.message, zoneNote, current].filter(Boolean).join(' ');

  return (
    <Section title="Estimate" footer={footer || undefined}>
      <ProgressBar permille={result.permille} />
      {row('percent', 'Done', result.percent)}
      {row('rate', 'Rate', result.rate)}
      {row('remaining', 'Time remaining', result.remaining)}
      {row('finish', 'Finishes', result.finish)}
    </Section>
  );
}

export function EtaCalculatorScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [zone] = useState(deviceTimeZone);
  const [unit, setUnit] = useState<WorkUnit>('items');
  const [base, setBase] = useState<ByteBase>(1000);
  const [totalText, setTotalText] = useState('');
  const [doneText, setDoneText] = useState('');
  const [mode, setMode] = useState<Mode>('elapsed');
  const [elapsedText, setElapsedText] = useState('');
  /** When the elapsed time was typed: the job started that long before this. */
  const [measuredAt, setMeasuredAt] = useState(0);
  const [startText, setStartText] = useState('');
  const [start, setStart] = useState<Reading<number>>({ state: 'empty' });
  const [rateText, setRateText] = useState('');
  const [period, setPeriod] = useState<RatePeriod>('second');

  const percent = unit === 'percent';
  const symbol = unitSymbol(unit, base);
  const total = percent ? ({ state: 'valid', value: HUNDRED } as const) : readAmount(totalText, 'total');
  const done = readAmount(doneText, 'amount done');
  const elapsed = readDuration(elapsedText);
  const rate = readAmount(rateText, 'rate');

  const work: Work | null =
    total.state === 'valid' && done.state === 'valid' ? { total: total.value, done: done.value, unit, base } : null;

  const elapsedMs = elapsed.state === 'valid' ? elapsed.value : null;
  const startMs = start.state === 'valid' ? start.value : null;
  let timing: Timing | null = null;
  if (mode === 'elapsed' && elapsedMs !== null) timing = { kind: 'elapsed', elapsedMs, measuredAt };
  if (mode === 'start' && startMs !== null) timing = { kind: 'start', startMs };
  if (mode === 'rate' && rate.state === 'valid') timing = { kind: 'rate', amount: rate.value, period };

  function changeStart(text: string) {
    setStartText(text);
    setStart(readStartTime(text, Date.now(), zone));
  }

  function changeElapsed(text: string) {
    setElapsedText(text);
    // As an updater, the clock is read when the change is applied.
    setMeasuredAt(Date.now);
  }

  function changeMode(next: Mode) {
    const now = Date.now();
    // Carry the time over, so that switching shows the same moment the other way.
    if (next === 'start' && mode === 'elapsed' && elapsedMs !== null && start.state !== 'valid') {
      changeStart(formatStartInput(measuredAt - elapsedMs, now, zone));
    } else if (next === 'elapsed' && mode === 'start' && startMs !== null && startMs <= now) {
      setElapsedText(formatElapsedInput(now - startMs));
      setMeasuredAt(now);
    }
    setMode(next);
  }

  function field(props: TextInputProps & { accessibilityLabel: string }) {
    return (
      <TextInput
        placeholderTextColor={colors.textSecondary}
        clearButtonMode="while-editing"
        returnKeyType="done"
        {...literalTextInput}
        style={[styles.input, largeText && stackedField, { color: colors.text }]}
        {...props}
      />
    );
  }

  const empty = totalText === '' && doneText === '' && elapsedText === '' && startText === '' && rateText === '';

  return (
    <Screen>
      <Section
        title="Work"
        footer={footerFor(
          [total, done],
          isByteUnit(unit) && unit !== 'B'
            ? `1 ${byteSymbol('KB', base)} is ${base} bytes${base === 1024 ? ', as many systems count' : ', as disk makers and network speeds count'}.`
            : 'A comma is read as a decimal point, so leave out thousands separators.',
        )}>
        <OptionRow label="Unit">
          <MenuButton label="Unit of work" options={WORK_UNITS} value={unit} onChange={setUnit} />
        </OptionRow>
        {isByteUnit(unit) && unit !== 'B' ? (
          <OptionRow label="Bytes in 1 KB">
            <SegmentedControl
              label="Bytes in a kilobyte"
              options={BASES}
              value={`${base}`}
              onChange={(value) => setBase(Number(value) as ByteBase)}
            />
          </OptionRow>
        ) : null}
        {percent ? null : (
          <OptionRow label={`Total (${symbol})`}>
            {field({
              accessibilityLabel: `Total amount of work, in ${symbol}`,
              value: totalText,
              onChangeText: setTotalText,
              placeholder: 'Total',
              keyboardType: 'decimal-pad',
            })}
          </OptionRow>
        )}
        <OptionRow label={`Done (${symbol})`}>
          {field({
            accessibilityLabel: `Amount done so far, in ${symbol}`,
            value: doneText,
            onChangeText: setDoneText,
            placeholder: 'So far',
            keyboardType: 'decimal-pad',
          })}
        </OptionRow>
      </Section>

      <Section
        title="Time"
        footer={
          mode === 'elapsed'
            ? footerFor([elapsed], 'How long the job has been running, such as 1:30 or 45 min.')
            : mode === 'start'
              ? footerFor([start], 'When the job started, such as 14:05, in local time.')
              : footerFor([rate], `How much the job does in a period, in ${symbol}.`)
        }>
        <View style={styles.modes}>
          <SegmentedControl label="Measure time by" options={MODES} value={mode} onChange={changeMode} />
        </View>
        {mode === 'elapsed' ? (
          <OptionRow label="Elapsed">
            {field({
              accessibilityLabel: 'Time elapsed since the job started',
              value: elapsedText,
              onChangeText: changeElapsed,
              placeholder: 'h:mm or 45 min',
              keyboardType: 'numbers-and-punctuation',
            })}
          </OptionRow>
        ) : null}
        {mode === 'start' ? (
          <OptionRow label="Started at">
            {field({
              accessibilityLabel: 'Time the job started',
              value: startText,
              onChangeText: changeStart,
              placeholder: 'hh:mm',
              keyboardType: 'numbers-and-punctuation',
            })}
          </OptionRow>
        ) : null}
        {mode === 'rate' ? (
          <>
            <OptionRow label={`Rate (${symbol})`}>
              {field({
                accessibilityLabel: `Known rate, in ${symbol} per ${period}`,
                value: rateText,
                onChangeText: setRateText,
                placeholder: 'Amount',
                keyboardType: 'decimal-pad',
              })}
            </OptionRow>
            <OptionRow label="Period">
              <MenuButton label="Rate period" options={PERIODS} value={period} onChange={setPeriod} />
            </OptionRow>
          </>
        ) : null}
      </Section>

      <ButtonRow>
        {mode === 'start' ? (
          <Button title="Now" onPress={() => changeStart(formatStartInput(Date.now(), Date.now(), zone))} />
        ) : null}
        <Button
          variant="secondary"
          title="Clear"
          disabled={empty}
          onPress={() => {
            setTotalText('');
            setDoneText('');
            setElapsedText('');
            changeStart('');
            setRateText('');
          }}
        />
      </ButtonRow>

      {work && timing ? <Results work={work} timing={timing} zone={zone} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    minHeight: 44,
    paddingLeft: 14,
    paddingRight: 6,
    fontFamily: monoFont,
    fontSize: 17,
    textAlign: 'right',
  },
  modes: {
    padding: 8,
  },
  barRow: {
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  message: {
    padding: 14,
    fontSize: 15,
  },
});
