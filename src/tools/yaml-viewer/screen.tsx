import { SymbolView } from 'expo-symbols';
import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';
import type { YamlVersion } from '@/yaml/parse';
import type { YamlIndent } from '@/yaml/stringify';

import { MAX_ENTRIES, treeLevel, type TreeEntry } from './tree';
import { formatIssue, viewYaml } from './yaml-viewer';

const VERSIONS = [
  { value: '1.2', label: 'YAML 1.2' },
  { value: '1.1', label: 'YAML 1.1' },
] as const;

const INDENTS = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
] as const;

const VERSION_NOTES: Record<YamlVersion, string> = {
  '1.2': 'Only true and false are booleans: yes, no, on and off are text. A %YAML directive in the text takes precedence.',
  '1.1': 'yes, no, on and off are booleans, 017 is octal and 1:30 is base 60, as in older tools. A %YAML directive in the text takes precedence.',
};

/** Warnings shown under the text. A text with many problems would otherwise push the result off the screen. */
const MAX_WARNINGS = 3;

export function YamlViewerScreen() {
  const colors = useTheme();
  const [version, setVersion] = useState<YamlVersion>('1.2');
  const [indent, setIndent] = useState<'2' | '4'>('2');
  const [expandFlow, setExpandFlow] = useState(false);
  const [input, setInput] = useState('');
  // The labels too, so that other text does not open whatever is now at the same positions.
  const [opened, setOpened] = useState<{ path: number[]; crumbs: string[] }>({ path: [], crumbs: [] });
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be checked.
  const text = useDeferredValue(input);
  const view = useMemo(
    () => viewYaml(text, { version, indent: Number(indent) as YamlIndent, expandFlow }),
    [text, version, indent, expandFlow],
  );
  const result = view.state === 'ok' ? view : null;
  const shown = useMemo(() => (result ? preview(result.output) : ''), [result]);
  const level = useMemo(
    () => (result ? treeLevel(result.documents, opened.path, opened.crumbs) : null),
    [result, opened],
  );

  const warnings = view.warnings.slice(0, MAX_WARNINGS);
  const moreWarnings = view.warnings.length - warnings.length;

  return (
    <Screen>
      <Section title="Options" footer={VERSION_NOTES[version]}>
        <OptionRow label="Read as">
          <SegmentedControl label="YAML version" options={VERSIONS} value={version} onChange={setVersion} />
        </OptionRow>
        <OptionRow label="Indent">
          <SegmentedControl label="Indent" options={INDENTS} value={indent} onChange={setIndent} />
        </OptionRow>
        <SwitchRow label="Expand flow style" value={expandFlow} onChange={setExpandFlow} />
      </Section>

      <Section title="YAML">
        <TextInput
          accessibilityLabel="YAML to view"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste YAML"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {view.state === 'error' ? <SectionFooter danger>{formatIssue(view.error)}</SectionFooter> : null}
      {warnings.map((warning, index) => (
        <SectionFooter key={index} danger>
          {formatIssue(warning)}
        </SectionFooter>
      ))}
      {moreWarnings > 0 ? (
        <SectionFooter danger>{`${moreWarnings} more ${moreWarnings === 1 ? 'warning' : 'warnings'}.`}</SectionFooter>
      ) : null}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy result'}
          disabled={!result}
          onPress={() => result && copy('output', result.output)}
        />
      </View>

      {result && level ? (
        <Section
          title={result.documents.length === 1 ? 'Structure' : `Structure, ${result.documents.length} documents`}
          footer={level.total > MAX_ENTRIES ? `The first ${MAX_ENTRIES} of ${level.total} are listed.` : undefined}>
          {level.path.length > 0 ? (
            <UpRow
              crumbs={level.crumbs}
              onPress={() => setOpened({ path: level.path.slice(0, -1), crumbs: level.crumbs.slice(0, -1) })}
            />
          ) : null}
          {level.entries.length === 0 ? (
            <TreeRow entry={{ label: 'Document', detail: describeScalarDocument(result.output), openable: false }} />
          ) : (
            level.entries.map((entry, index) => (
              <TreeRow
                key={index}
                entry={entry}
                onPress={() => setOpened({ path: [...level.path, index], crumbs: [...level.crumbs, entry.label] })}
              />
            ))
          )}
        </Section>
      ) : null}

      {result ? (
        <Section
          title="Formatted"
          footer={shown === result.output ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', result.output)} />
        </Section>
      ) : null}
    </Screen>
  );
}

/** A document that is a single value, such as a string, has no entries to list. */
function describeScalarDocument(output: string): string {
  const firstLine = output.split('\n')[0];
  return firstLine.length > 60 ? `${firstLine.slice(0, 60)}…` : firstLine;
}

function UpRow({ crumbs, onPress }: { crumbs: string[]; onPress: () => void }) {
  const colors = useTheme();
  const trail = ['Top', ...crumbs].join(' › ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back up from ${trail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      <SymbolView name="chevron.left" size={13} tintColor={colors.accent} weight="semibold" />
      <Text numberOfLines={2} style={[styles.trail, { color: colors.accent }]}>
        {trail}
      </Text>
    </Pressable>
  );
}

function TreeRow({ entry, onPress }: { entry: TreeEntry; onPress?: () => void }) {
  const colors = useTheme();
  const content = (
    <>
      <Text numberOfLines={1} style={[styles.label, { color: colors.text }]}>
        {entry.label}
      </Text>
      <Text numberOfLines={2} style={[styles.detail, { color: colors.textSecondary }]}>
        {entry.detail}
      </Text>
      {entry.openable ? (
        <SymbolView name="chevron.right" size={13} tintColor={colors.chevron} weight="semibold" />
      ) : null}
    </>
  );
  if (!entry.openable || !onPress) {
    return (
      <View accessible accessibilityLabel={`${entry.label}, ${entry.detail}`} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.label}, ${entry.detail}`}
      accessibilityHint="Opens it"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 104,
    maxHeight: 240,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  trail: {
    flex: 1,
    fontSize: 15,
  },
  label: {
    flexShrink: 1,
    maxWidth: '50%',
    fontFamily: monoFont,
    fontSize: 14,
  },
  detail: {
    flex: 1,
    textAlign: 'right',
    fontFamily: monoFont,
    fontSize: 13,
  },
});
