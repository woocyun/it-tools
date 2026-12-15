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

import { convertTomlToJson, describeNote } from './toml-to-json';

type Style = 'pretty' | 'minified';

const STYLES = [
  { value: 'pretty', label: 'Pretty' },
  { value: 'minified', label: 'Minified' },
] as const;

const INDENTS = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
  { value: 'tab', label: 'Tab' },
] as const;

const INPUT_FOOTER =
  'Reads TOML 1.0. Tables become objects and arrays of tables arrays of objects, in the order of the text. ' +
  'Integers keep every digit and floats stay floats, such as 1.0.';

export function TomlToJsonScreen() {
  const colors = useTheme();
  const [style, setStyle] = useState<Style>('pretty');
  const [indent, setIndent] = useState<Indent>('2');
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const result = useMemo(
    () => convertTomlToJson(text, { indent: style === 'pretty' ? indent : null }),
    [text, style, indent],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.json) : ''), [ok]);

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Style">
          <SegmentedControl label="Style" options={STYLES} value={style} onChange={setStyle} />
        </OptionRow>
        {style === 'pretty' ? (
          <OptionRow label="Indent">
            <SegmentedControl label="Indent" options={INDENTS} value={indent} onChange={setIndent} />
          </OptionRow>
        ) : null}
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
          title={copiedKey === 'output' ? 'Copied' : 'Copy JSON'}
          disabled={!ok}
          onPress={() => ok && copy('output', ok.json)}
        />
      </View>

      {ok ? (
        <Section title="JSON" footer={shown === ok.json ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', ok.json)} />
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
