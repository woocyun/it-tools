import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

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

import { convertYamlToToml, describeNote, formatIssue } from './yaml-to-toml';

const VERSIONS = [
  { value: '1.2', label: 'YAML 1.2' },
  { value: '1.1', label: 'YAML 1.1' },
] as const;

const VERSION_NOTES: Record<YamlVersion, string> = {
  '1.2': 'Only true and false are booleans: yes, no, on and off are text. A %YAML directive in the text takes precedence.',
  '1.1': 'yes, no, on and off are booleans, 017 is octal and 2001-12-14 is a date, as in older tools. A %YAML directive in the text takes precedence.',
};

const OPTIONS_FOOTER =
  'Small tables inline writes short mappings of plain values as { x = 1, y = 2 } instead of [sections]. ' +
  'Multi-line strings writes text with line breaks between """ quotes, on several lines.';

const INPUT_FOOTER =
  'One document whose top is a mapping. Mappings become [tables] and lists of mappings [[arrays of tables]]; ' +
  'aliases and merge keys are expanded. Integers, floats, .inf, .nan and timestamps keep their types. TOML has no ' +
  'null: keys that are null are left out, and null in a list is refused. Integers beyond 64 bits become strings.';

/** Warnings shown under the text. A text with many problems would otherwise push the result off the screen. */
const MAX_WARNINGS = 3;

export function YamlToTomlScreen() {
  const colors = useTheme();
  const [version, setVersion] = useState<YamlVersion>('1.2');
  const [inlineSmallTables, setInlineSmallTables] = useState(false);
  const [multilineStrings, setMultilineStrings] = useState(true);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const result = useMemo(
    () => convertYamlToToml(text, { version, inlineSmallTables, multilineStrings }),
    [text, version, inlineSmallTables, multilineStrings],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.toml) : ''), [ok]);

  const warnings = result.warnings.slice(0, MAX_WARNINGS);
  const moreWarnings = result.warnings.length - warnings.length;

  return (
    <Screen>
      <Section title="Options" footer={`${VERSION_NOTES[version]}\n${OPTIONS_FOOTER}`}>
        <OptionRow label="Read as">
          <SegmentedControl label="YAML version" options={VERSIONS} value={version} onChange={setVersion} />
        </OptionRow>
        <SwitchRow label="Small tables inline" value={inlineSmallTables} onChange={setInlineSmallTables} />
        <SwitchRow label="Multi-line strings" value={multilineStrings} onChange={setMultilineStrings} />
      </Section>

      <Section title="YAML" footer={INPUT_FOOTER}>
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
      {ok?.notes.map((note) => <SectionFooter key={note}>{describeNote(note)}</SectionFooter>)}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy TOML'}
          disabled={!ok || ok.toml === ''}
          onPress={() => ok && copy('output', ok.toml)}
        />
      </View>

      {ok && ok.toml !== '' ? (
        <Section
          title="TOML"
          footer={shown === ok.toml ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', ok.toml)} />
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
