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
import type { Indent } from '@/json/print';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';

import { convertXmlToJson, leftOutNote, problemText } from './xml-to-json';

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

const MAPPING =
  'Elements become keys and repeated elements become arrays. Attributes become keys starting with @ and #text ' +
  "holds an element's text, with CDATA joined in. <a/> becomes null, <a></a> becomes \"\". Comments are left out " +
  'and names keep their namespace prefixes.';

export function XmlToJsonScreen() {
  const colors = useTheme();
  const [style, setStyle] = useState<Style>('pretty');
  const [indent, setIndent] = useState<Indent>('2');
  const [types, setTypes] = useState(false);
  const [alwaysArrays, setAlwaysArrays] = useState(false);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const result = useMemo(
    () => convertXmlToJson(text, { types, alwaysArrays, indent: style === 'pretty' ? indent : null }),
    [text, types, alwaysArrays, style, indent],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.json) : ''), [ok]);
  const warnings = result.kind === 'empty' ? [] : result.warnings;
  const notes = [
    ...warnings.map((warning) => `Warning: ${problemText(warning)}`),
    ok ? leftOutNote(ok.comments, ok.processingInstructions) : null,
  ].filter((note) => note !== null);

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
        <SwitchRow label="Detect numbers and booleans" value={types} onChange={setTypes} />
        <SwitchRow label="Always use arrays" value={alwaysArrays} onChange={setAlwaysArrays} />
      </Section>

      <Section title="XML" footer={MAPPING}>
        <TextInput
          accessibilityLabel="XML to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste XML"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{result.message}</SectionFooter> : null}
      {notes.length > 0 ? <SectionFooter>{notes.join('\n')}</SectionFooter> : null}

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
        <Section
          title="JSON"
          footer={shown === ok.json ? undefined : 'Only the start is shown. Copying takes all of it.'}>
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
