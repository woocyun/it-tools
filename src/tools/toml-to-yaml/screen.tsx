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
import type { YamlIndent } from '@/yaml/stringify';

import { convertTomlToYaml, describeNote } from './toml-to-yaml';

type Style = 'block' | 'flow';

const STYLES = [
  { value: 'block', label: 'Block' },
  { value: 'flow', label: 'Short on one line' },
] as const;

const INDENTS = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
] as const;

const OPTIONS_FOOTER =
  'Short on one line writes small lists and mappings of plain values as [a, b] and { x: 1 }. Quoting for YAML 1.1 ' +
  'also quotes strings such as yes, no, on, off, 012 and 1:30, which older YAML readers take as booleans or numbers.';

const INPUT_FOOTER =
  'Reads TOML 1.0. Tables become mappings and arrays of tables lists of mappings, in the order of the text. ' +
  'Integers keep every digit, floats stay floats, such as 1.0, and dates and offset date-times become !!timestamp values. The YAML is version 1.2.';

export function TomlToYamlScreen() {
  const colors = useTheme();
  const [indent, setIndent] = useState<'2' | '4'>('2');
  const [style, setStyle] = useState<Style>('block');
  const [quoteYaml11, setQuoteYaml11] = useState(true);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const result = useMemo(
    () =>
      convertTomlToYaml(text, { indent: Number(indent) as YamlIndent, shortFlow: style === 'flow', quoteYaml11 }),
    [text, indent, style, quoteYaml11],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.yaml) : ''), [ok]);

  return (
    <Screen>
      <Section title="Options" footer={OPTIONS_FOOTER}>
        <OptionRow label="Indent">
          <SegmentedControl label="Indent" options={INDENTS} value={indent} onChange={setIndent} />
        </OptionRow>
        <OptionRow label="Style">
          <SegmentedControl label="Style" options={STYLES} value={style} onChange={setStyle} />
        </OptionRow>
        <SwitchRow label="Quote for YAML 1.1" value={quoteYaml11} onChange={setQuoteYaml11} />
      </Section>

      <Section title="TOML" footer={INPUT_FOOTER}>
        <TextInput
          accessibilityLabel="TOML to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste TOML"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{result.message}</SectionFooter> : null}
      {ok?.notes.map((note) => <SectionFooter key={note}>{describeNote(note)}</SectionFooter>)}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy YAML'}
          disabled={!ok}
          onPress={() => ok && copy('output', ok.yaml)}
        />
      </View>

      {ok ? (
        <Section
          title="YAML"
          footer={shown === ok.yaml ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', ok.yaml)} />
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
