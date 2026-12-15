import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import type { Indent } from '@/json/print';
import { monoFont, useTheme } from '@/theme';
import type { YamlVersion } from '@/yaml/parse';

import { convertYamlToJson, describeNotes, formatIssue } from './yaml-to-json';

type Style = 'pretty' | 'minified';

const VERSIONS = [
  { value: '1.2', label: 'YAML 1.2' },
  { value: '1.1', label: 'YAML 1.1' },
] as const;

const STYLES = [
  { value: 'pretty', label: 'Pretty' },
  { value: 'minified', label: 'Minified' },
] as const;

const INDENTS = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
  { value: 'tab', label: 'Tab' },
] as const;

const VERSION_NOTES: Record<YamlVersion, string> = {
  '1.2': 'Only true and false are booleans: yes, no, on and off are text. A %YAML directive in the text takes precedence.',
  '1.1': 'yes, no, on and off are booleans, 017 is octal and 2001-12-14 is a timestamp, as in older tools. A %YAML directive in the text takes precedence.',
};

/** Warnings shown under the text. A text with many problems would otherwise push the result off the screen. */
const MAX_WARNINGS = 3;

export function YamlToJsonScreen() {
  const colors = useTheme();
  const [version, setVersion] = useState<YamlVersion>('1.2');
  const [style, setStyle] = useState<Style>('pretty');
  const [indent, setIndent] = useState<Indent>('2');
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const result = useMemo(
    () => convertYamlToJson(text, { version, indent: style === 'pretty' ? indent : null }),
    [text, version, style, indent],
  );
  const output = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (output ? preview(output.json) : ''), [output]);

  const warnings = result.warnings.slice(0, MAX_WARNINGS);
  const moreWarnings = result.warnings.length - warnings.length;
  const footer = output
    ? [
        ...describeNotes(output.documents, output.notes),
        ...(shown === output.json ? [] : ['Only the start is shown. Copying takes all of it.']),
      ].join('\n')
    : '';

  return (
    <Screen>
      <Section title="Options" footer={VERSION_NOTES[version]}>
        <OptionRow label="Read as">
          <SegmentedControl label="YAML version" options={VERSIONS} value={version} onChange={setVersion} />
        </OptionRow>
        <OptionRow label="Style">
          <SegmentedControl label="Style" options={STYLES} value={style} onChange={setStyle} />
        </OptionRow>
        {style === 'pretty' ? (
          <OptionRow label="Indent">
            <SegmentedControl label="Indent" options={INDENTS} value={indent} onChange={setIndent} />
          </OptionRow>
        ) : null}
      </Section>

      <Section title="YAML">
        <TextInput
          accessibilityLabel="YAML to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste YAML"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{result.message}</SectionFooter> : null}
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
          title={copiedKey === 'output' ? 'Copied' : 'Copy JSON'}
          disabled={!output}
          onPress={() => output && copy('output', output.json)}
        />
      </View>

      {output ? (
        <Section title="JSON" footer={footer || undefined}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', output.json)} />
        </Section>
      ) : null}
    </Screen>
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
});
