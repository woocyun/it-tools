import { SymbolView } from 'expo-symbols';
import { useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { registeredCodes, unofficialCodes, type StatusCode, type StatusState } from './codes';
import { groupByClass, searchCodes } from './search';

const stateLabels: Record<Exclude<StatusState, 'current'>, string> = {
  deprecated: 'Deprecated',
  obsolete: 'Obsolete',
  unused: 'Unused',
  temporary: 'Temporary',
};

/** The short line under a code's phrase in the list, if it needs one. */
function subtitle(status: StatusCode): string | undefined {
  if (status.origin) return status.origin;
  if (status.state === 'current') return undefined;
  const label = stateLabels[status.state];
  return status.state === 'unused' && status.aliases.length > 0 ? `${label}, once “${status.aliases[0]}”` : label;
}

function key(status: StatusCode): string {
  return `${status.origin ? 'unofficial' : 'registered'}-${status.code}`;
}

function CodeRow({ status, expanded, onPress }: { status: StatusCode; expanded: boolean; onPress: () => void }) {
  const colors = useTheme();
  const note = subtitle(status);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={[status.code, status.phrase, note].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      <Text style={[styles.code, { color: colors.text }]}>{status.code}</Text>
      <View style={styles.rowText}>
        <Text style={[styles.phrase, { color: colors.text }]}>{status.phrase}</Text>
        {note ? <Text style={[styles.note, { color: colors.textSecondary }]}>{note}</Text> : null}
      </View>
      <SymbolView
        name={expanded ? 'chevron.up' : 'chevron.down'}
        size={13}
        tintColor={colors.chevron}
        weight="semibold"
      />
    </Pressable>
  );
}

function Details({ status }: { status: StatusCode }) {
  const colors = useTheme();
  const lines: [string, string][] = [];
  if (status.aliases.length > 0) lines.push(['Also called', status.aliases.join(', ')]);
  lines.push(status.origin ? ['Used by', status.spec] : ['Specification', status.spec]);
  return (
    <View style={styles.details}>
      <Text selectable style={[styles.description, { color: colors.text }]}>
        {status.description}
      </Text>
      {lines.map(([label, value]) => (
        <Text key={label} selectable style={[styles.detailLine, { color: colors.textSecondary }]}>
          {label}: {value}
        </Text>
      ))}
    </View>
  );
}

export function HttpStatusCodesScreen() {
  const colors = useTheme();
  const [query, setQuery] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const { copiedKey, copy } = useCopy();

  const groups = groupByClass(searchCodes(registeredCodes, query));
  const unofficial = searchCodes(unofficialCodes, query);
  const nothing = groups.length === 0 && unofficial.length === 0;

  function rows(codes: readonly StatusCode[]): ReactElement[] {
    return codes.flatMap((status) => {
      const rowKey = key(status);
      const expanded = expandedKey === rowKey;
      const row = (
        <CodeRow
          key={rowKey}
          status={status}
          expanded={expanded}
          onPress={() => setExpandedKey(expanded ? null : rowKey)}
        />
      );
      if (!expanded) return [row];
      const both = `${status.code} ${status.phrase}`;
      return [
        row,
        <Details key={`${rowKey}-details`} status={status} />,
        <ValueRow
          key={`${rowKey}-code`}
          label="Code"
          value={String(status.code)}
          copied={copiedKey === `${rowKey}-code`}
          onCopy={() => copy(`${rowKey}-code`, String(status.code))}
        />,
        <ValueRow
          key={`${rowKey}-both`}
          label="Code and phrase"
          value={both}
          copied={copiedKey === `${rowKey}-both`}
          onCopy={() => copy(`${rowKey}-both`, both)}
        />,
      ];
    });
  }

  return (
    <Screen>
      <Section
        title="Search"
        footer={
          nothing ? (
            <SectionFooter>No status codes match “{query.trim()}”.</SectionFooter>
          ) : (
            <SectionFooter>A number such as 40 or 5xx, or words from a name or description.</SectionFooter>
          )
        }>
        <TextInput
          {...literalTextInput}
          accessibilityLabel="Search status codes"
          value={query}
          onChangeText={setQuery}
          placeholder="Code or name"
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="search"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {groups.map((group) => (
        <Section key={group.statusClass} title={group.title}>
          {rows(group.codes)}
        </Section>
      ))}

      {unofficial.length > 0 ? (
        <Section
          title="Unofficial"
          footer="Not in the IANA registry. Sent or logged by particular servers and services, not by HTTP in general.">
          {rows(unofficial)}
        </Section>
      ) : null}

      {nothing ? null : (
        <SectionFooter>Registered codes as listed by the IANA HTTP Status Code Registry, updated 8 December 2026.</SectionFooter>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    fontSize: 17,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  code: {
    width: 40,
    fontFamily: monoFont,
    fontSize: 16,
    fontWeight: '600',
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  phrase: {
    fontSize: 16,
  },
  note: {
    fontSize: 12,
  },
  details: {
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  description: {
    fontSize: 15,
    lineHeight: 21,
  },
  detailLine: {
    fontSize: 13,
    lineHeight: 18,
  },
});
