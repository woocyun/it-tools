import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { parseJson } from './parse';
import { preview } from './preview';
import { printJson, type Indent } from './print';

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

export function JsonFormatterScreen() {
  const colors = useTheme();
  const [style, setStyle] = useState<Style>('pretty');
  const [indent, setIndent] = useState<Indent>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be formatted.
  const text = useDeferredValue(input);
  const parsed = useMemo(() => parseJson(text), [text]);
  const output = useMemo(() => {
    if (!parsed.ok || parsed.node === null) return null;
    const value = printJson(parsed.node, { indent: style === 'pretty' ? indent : null, sortKeys });
    return value === null ? { tooLong: true as const } : { tooLong: false as const, value, shown: preview(value) };
  }, [parsed, style, indent, sortKeys]);
  const result = output && !output.tooLong ? output : null;

  return (
    <Screen>
      <Section
        title="Options"
        footer={sortKeys ? 'Keys are sorted by character code, so capital letters come first.' : undefined}>
        <OptionRow label="Style">
          <SegmentedControl label="Style" options={STYLES} value={style} onChange={setStyle} />
        </OptionRow>
        {style === 'pretty' ? (
          <OptionRow label="Indent">
            <SegmentedControl label="Indent" options={INDENTS} value={indent} onChange={setIndent} />
          </OptionRow>
        ) : null}
        <SwitchRow label="Sort keys" value={sortKeys} onChange={setSortKeys} />
      </Section>

      <Section title="JSON">
        <TextInput
          accessibilityLabel="JSON to format"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste JSON"
          placeholderTextColor={colors.textSecondary}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          // The only way to keep iOS from curling typed quotes, which JSON cannot have.
          keyboardType="ascii-capable"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {!parsed.ok ? (
        <SectionFooter danger>
          {`Line ${parsed.error.line}, column ${parsed.error.column}: ${parsed.error.message}`}
        </SectionFooter>
      ) : output?.tooLong ? (
        <SectionFooter danger>This is valid JSON, but too long to indent. It can still be minified.</SectionFooter>
      ) : null}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy result'}
          disabled={!result}
          onPress={() => result && copy('output', result.value)}
        />
      </View>

      {result ? (
        <Section
          title={style === 'pretty' ? 'Formatted' : 'Minified'}
          footer={result.shown === result.value ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={result.shown} copied={copiedKey === 'output'} onCopy={() => copy('output', result.value)} />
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
