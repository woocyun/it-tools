import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';
import type { Escaped, UrlParts } from '@/url/inspect';

export type PartRowData = {
  key: string;
  label: string;
  /** Shown in the row. `null` shows `empty` in a muted color, and the row does not copy. */
  value: string | null;
  /** What is copied, when it is not `value`. */
  copyValue?: string;
  empty?: string;
  /** A line under the value, such as what it means. */
  note?: string;
};

type PartRowProps = Omit<PartRowData, 'key'> & { copied: boolean; onCopy: () => void };

/**
 * A labeled value that copies when pressed. The copy icon sits on the label's
 * line, so it stays in view however long the value is.
 */
export function PartRow({ label, value, empty = 'None', note, copied, onCopy }: PartRowProps) {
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
      accessibilityLabel={[label, value, note].filter(Boolean).join(', ')}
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
      {note ? <Text style={[styles.label, { color: colors.textSecondary }]}>{note}</Text> : null}
    </Pressable>
  );
}

/** A part as written, then decoded when decoding changes it. */
function escapedRows(key: string, label: string, part: Escaped | null, empty: string): PartRowData[] {
  if (part === null) return [{ key, label, value: null }];
  const rows: PartRowData[] = [{ key, label, value: part.raw === '' ? null : part.raw, empty }];
  if (part.decoded !== part.raw) rows.push({ key: `${key}-decoded`, label: `${label}, decoded`, value: part.decoded });
  return rows;
}

function partRows(parts: UrlParts): PartRowData[] {
  const { host, port } = parts;
  const rows: PartRowData[] = [{ key: 'scheme', label: 'Scheme', value: parts.scheme }];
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
  if (parts.port?.isDefault) notes.push('No port, or the default port, is given, so the default for the scheme applies.');
  if (parts.origin === null) notes.push('Only http, https, ws, wss, ftp and blob URLs have an origin.');
  return notes.join(' ');
}

/** The "Parts" and "Query parameters" sections for a parsed URL. Each row copies its value. */
export function UrlPartsSections({ parts }: { parts: UrlParts }) {
  const { copiedKey, copy } = useCopy();

  const renderRow = (row: PartRowData) => (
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
    <>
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
  );
}

const styles = StyleSheet.create({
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
