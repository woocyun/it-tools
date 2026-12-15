import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  calendarFacts,
  formatExcel,
  formatHttp,
  formats,
  formatUnixMilliseconds,
  formatUnixSeconds,
  getFormat,
  type InputFormatId,
  type Parsed,
  parseDateTime,
} from './date-time';
import { deviceTimeZone } from '@/date/device-zone';
import { formatIsoLocal, formatIsoUtc, formatReadable, formatRelative } from '@/date/format';
import { formatOffset, type TimeZone } from '@/date/zone';

const FORMAT_OPTIONS: readonly { value: InputFormatId; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  ...formats.map((format) => ({ value: format.id, label: format.name })),
];

/** Formats typed as plain numbers, which get the number keyboard. */
const NUMERIC_FORMATS: readonly InputFormatId[] = ['unix-seconds', 'unix-milliseconds', 'excel'];

/** The current time, written in the input format. */
function nowIn(now: number, format: InputFormatId, zone: TimeZone): string {
  switch (format) {
    case 'auto':
    case 'iso':
      return formatIsoUtc(now);
    case 'unix-seconds':
      return formatUnixSeconds(Math.floor(now / 1000) * 1000);
    case 'unix-milliseconds':
      return formatUnixMilliseconds(now);
    case 'http':
      return formatHttp(now);
    case 'readable-local':
      return formatReadable(now, zone);
    case 'readable-utc':
      return formatReadable(now, 'utc');
    case 'excel':
      return formatExcel(now) ?? '';
  }
}

/** The current time, updated every second, and a way to set it at once. */
function useNow(): [number, (now: number) => void] {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return [now, setNow];
}

function Status({ result, format, editing }: { result: Parsed; format: InputFormatId; editing: boolean }) {
  switch (result.state) {
    case 'empty':
      return format === 'auto' ? (
        <SectionFooter>
          On Automatic, the format is worked out from what you type. A plain number is read as Unix time: seconds up
          to 11 digits, milliseconds from 12.
        </SectionFooter>
      ) : (
        <SectionFooter>{getFormat(format).expected}</SectionFooter>
      );
    case 'incomplete':
      return editing ? (
        <SectionFooter>{result.expected}</SectionFooter>
      ) : (
        <SectionFooter danger>This is incomplete. {result.expected}</SectionFooter>
      );
    case 'invalid':
      return <SectionFooter danger>{result.error}</SectionFooter>;
    case 'valid': {
      const detected = format === 'auto' ? `Detected: ${getFormat(result.format).name}.` : '';
      const text = [detected, result.note].filter(Boolean).join(' ');
      return text ? <SectionFooter>{text}</SectionFooter> : null;
    }
  }
}

export function DateTimeConverterScreen() {
  const colors = useTheme();
  const [zone] = useState(deviceTimeZone);
  const [input, setInput] = useState('');
  const [format, setFormat] = useState<InputFormatId>('auto');
  const [editing, setEditing] = useState(false);
  const { copiedKey, copy } = useCopy();

  const result = parseDateTime(input, format, zone);
  const [now, setNow] = useNow();

  function row(key: string, label: string, value: string, layout: 'inline' | 'stacked' = 'stacked') {
    return (
      <ValueRow
        key={key}
        label={label}
        value={value}
        layout={layout}
        copied={copiedKey === key}
        onCopy={() => copy(key, value)}
      />
    );
  }

  let results = null;
  if (result.state === 'valid') {
    const { ms } = result;
    const excel = formatExcel(ms);
    const local = calendarFacts(ms, zone);
    const inUtc = calendarFacts(ms, 'utc');
    const offset = formatOffset(zone.offsetAt(ms));
    const sameDay = local.dayOfYear === inUtc.dayOfYear;

    results = (
      <>
        <Section
          title="Formats"
          footer={[
            `Local values are in this device’s time zone, ${zone.name} (UTC${offset} at this date and time).`,
            excel === null ? 'Excel serial dates start in 1900.' : 'The Excel serial date is in UTC.',
          ].join(' ')}>
          {row('iso-utc', 'ISO 8601, UTC', formatIsoUtc(ms))}
          {row('iso-local', 'ISO 8601, local', formatIsoLocal(ms, zone))}
          {row('unix-seconds', 'Unix time in seconds', formatUnixSeconds(ms))}
          {row('unix-milliseconds', 'Unix time in milliseconds', formatUnixMilliseconds(ms))}
          {row('http', 'RFC 2822 / HTTP date', formatHttp(ms))}
          {row('readable-local', 'Readable, local', formatReadable(ms, zone))}
          {row('readable-utc', 'Readable, UTC', formatReadable(ms, 'utc'))}
          {excel === null ? null : row('excel', 'Excel serial date', excel)}
          {row('relative', 'Relative to now', formatRelative(ms, now))}
        </Section>

        <Section
          title="Calendar"
          footer={
            sameDay
              ? `For the date in ${zone.name}, which is the same in UTC.`
              : `For the date in ${zone.name}. In UTC it is ${inUtc.weekday}, week ${inUtc.week}, day ${inUtc.dayOfYear}.`
          }>
          {row('weekday', 'Day of the week', local.weekday, 'inline')}
          {row('week', 'ISO week number', String(local.week), 'inline')}
          {row('week-date', 'ISO week date', local.weekDate, 'inline')}
          {row('day-of-year', `Day of the year (of ${local.daysInYear})`, String(local.dayOfYear), 'inline')}
        </Section>
      </>
    );
  }

  return (
    <Screen>
      <Section title="Date and time" footer={<Status result={result} format={format} editing={editing} />}>
        <OptionRow label="Format">
          <MenuButton label="Input format" options={FORMAT_OPTIONS} value={format} onChange={setFormat} />
        </OptionRow>
        {/* Multiline so that a long date wraps and stays in view. Return closes the keyboard. */}
        <TextInput
          accessibilityLabel="Date and time to convert"
          value={input}
          onChangeText={setInput}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          placeholder="Type or paste a date and time"
          placeholderTextColor={colors.textSecondary}
          multiline
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          {...literalTextInput}
          // Digits first for formats that are only numbers. The minus key is on the same page.
          keyboardType={NUMERIC_FORMATS.includes(format) ? 'numbers-and-punctuation' : literalTextInput.keyboardType}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        <Button
          title="Now"
          onPress={() => {
            const current = Date.now();
            setNow(current);
            setInput(nowIn(current, format, zone));
          }}
        />
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>

      {results}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
