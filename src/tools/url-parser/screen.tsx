import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';

import { inspectUrl, type Escaped, type Inspection, type UrlParts } from './inspect';

const PLACEHOLDER = 'https://example.com/path?q=1';
const EXAMPLE = 'https://user:secret@example.com:8080/docs/caf%C3%A9?lang=en&tag=a&tag=b+c#intro';

type Row = {
  key: string;
  label: string;
  /** Shown in the row. `null` shows `empty` in a muted color, and the row does not copy. */
  value: string | null;
  /** What is copied, when it is not `value`. */
  copyValue?: string;
  empty?: string;
};

type PartRowProps = Omit<Row, 'key'> & { copied: boolean; onCopy: () => void };

/**
 * A labeled value that copies when pressed. The copy icon sits on the label's
 * line, so it stays in view however long the value is.
 */
function PartRow({ label, value, empty = 'None', copied, onCopy }: PartRowProps) {
  const colors = useTheme();
  if (value === null) {
    return (
      <View style={styles.row} accessible accessibilityLabel={`${label}, ${empty}`}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
        <Text style={[styles.muted, { color: colors.textSecondary }]}>{empty}</Text>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint="Copies the value"
      onPress={onCopy}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      <View style={styles.header}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
        <SymbolView name={copied ? 'checkmark' : 'doc.on.doc'} size={15} tintColor={colors.accent} weight="medium" />
      </View>
      <Text selectable style={[styles.value, { color: colors.text }]}>
        {value}
      </Text>
    </Pressable>
  );
}

/** A part as written, then decoded when decoding changes it. */
function escapedRows(key: string, label: string, part: Escaped | null, empty: string): Row[] {
  if (part === null) return [{ key, label, value: null }];
  const rows: Row[] = [{ key, label, value: part.raw === '' ? null : part.raw, empty }];
  if (part.decoded !== part.raw) rows.push({ key: `${key}-decoded`, label: `${label}, decoded`, value: part.decoded });
  return rows;
}

function partRows(parts: UrlParts): Row[] {
  const { host, port } = parts;
  const rows: Row[] = [{ key: 'scheme', label: 'Scheme', value: parts.scheme }];
  rows.push(...escapedRows('username', 'Username', parts.username, 'None'));
  rows.push(...escapedRows('password', 'Password', parts.password, 'None'));
  if (host === null) {
    rows.push({ key: 'host', label: 'Host name', value: null });
  } else {
    rows.push({ key: 'host', label: 'Host name', value: host.ascii ?? host.unicode, empty: 'Empty' });
    if (host.ascii !== null && host.unicode !== null) {
      rows.push({ key: 'host-unicode', label: 'Host name, Unicode', value: host.unicode });
    }
  }
  rows.push({
    key: 'port',
    label: 'Port',
    value: port === null ? null : port.isDefault ? `${port.value} (default)` : `${port.value}`,
    copyValue: port === null ? undefined : `${port.value}`,
  });
  rows.push(...escapedRows('path', 'Path', parts.path, 'Empty'));
  rows.push({ key: 'query', label: 'Query', value: parts.query || null, empty: parts.query === null ? 'None' : 'Empty' });
  rows.push(...escapedRows('fragment', 'Fragment', parts.fragment, 'Empty'));
  rows.push({ key: 'origin', label: 'Origin', value: parts.origin, empty: 'None (opaque)' });
  return rows;
}

function partsFooter(parts: UrlParts): string {
  const notes: string[] = [];
  if (parts.host?.ascii === null) {
    notes.push(
      'The host name is shown in Unicode. It holds characters, such as right-to-left letters or joiners, whose ASCII (Punycode) form this tool cannot work out with certainty.',
    );
  }
  if (parts.port?.isDefault) notes.push('No port is given, so the default for the scheme applies.');
  if (parts.origin === null) notes.push('Only http, https, ws, wss, ftp and blob URLs have an origin.');
  return notes.join(' ');
}

function Status({ inspection, editing }: { inspection: Inspection; editing: boolean }) {
  switch (inspection.status) {
    case 'empty':
      return <SectionFooter>Text without a scheme is read as an https URL. What you type is not stored or sent.</SectionFooter>;
    case 'incomplete':
      return <SectionFooter danger={!editing}>{inspection.message}</SectionFooter>;
    case 'invalid':
      return <SectionFooter danger>{inspection.message}</SectionFooter>;
    case 'parsed':
      return inspection.assumedScheme ? (
        <SectionFooter>No scheme was given, so https:// is assumed.</SectionFooter>
      ) : (
        <SectionFooter>Read as browsers read it, following the WHATWG URL Standard.</SectionFooter>
      );
  }
}

export function UrlParserScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState(false);
  const { copiedKey, copy } = useCopy();
  const inspection = inspectUrl(input);
  const parts = inspection.status === 'parsed' ? inspection.parts : null;

  const renderRow = (row: Row) => (
    <PartRow
      key={row.key}
      label={row.label}
      value={row.value}
      empty={row.empty}
      copied={copiedKey === row.key}
      onCopy={() => copy(row.key, row.copyValue ?? row.value ?? '')}
    />
  );

  return (
    <Screen>
      <Section title="URL" footer={<Status inspection={inspection} editing={editing} />}>
        {/* Multiline so that a long URL wraps and stays in view. Return closes the keyboard. */}
        <TextInput
          accessibilityLabel="URL to parse"
          value={input}
          onChangeText={setInput}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          placeholder={PLACEHOLDER}
          placeholderTextColor={colors.textSecondary}
          multiline
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button variant="secondary" title="Example" disabled={input === EXAMPLE} onPress={() => setInput(EXAMPLE)} />
      </View>

      {parts ? (
        <>
          <Section title="Normalized" footer="The URL as a browser writes it out.">
            {renderRow({ key: 'href', label: 'URL', value: parts.href })}
          </Section>

          <Section title="Parts" footer={partsFooter(parts) || undefined}>
            {partRows(parts).map(renderRow)}
          </Section>

          {parts.params.length > 0 ? (
            <Section title="Query parameters" footer="Decoded, with + read as a space, in the order they appear.">
              {parts.params.map((param, index) =>
                renderRow({
                  key: `param-${index}`,
                  label: param.name === '' ? '(no name)' : param.name,
                  value: param.value === '' ? null : param.value,
                  empty: 'Empty',
                }),
              )}
            </Section>
          ) : null}
        </>
      ) : null}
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
  row: {
    gap: 4,
    minHeight: 48,
    justifyContent: 'center',
    paddingLeft: 14,
    paddingRight: 14,
    paddingVertical: 9,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  // Left to right even when the text starts with a right-to-left letter, so
  // a host such as an Arabic domain keeps its labels in URL order.
  label: {
    fontSize: 13,
    writingDirection: 'ltr',
  },
  value: {
    fontFamily: monoFont,
    fontSize: 13,
    writingDirection: 'ltr',
  },
  muted: {
    fontSize: 13,
    fontStyle: 'italic',
  },
});
