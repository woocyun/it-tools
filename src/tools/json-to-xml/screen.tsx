import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';
import type { Indent } from '@/xml/print';

import { convertJsonToXml, renamedNote } from './json-to-xml';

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
  'Keys become elements and arrays repeat them. Keys starting with @ become attributes and #text holds an ' +
  "element's text. null and {} become empty elements like <a/>, \"\" becomes <a></a>. Numbers keep every digit. " +
  'Characters a name cannot have become _.';

export function JsonToXmlScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [style, setStyle] = useState<Style>('pretty');
  const [indent, setIndent] = useState<Indent>('2');
  const [declaration, setDeclaration] = useState(true);
  const [rootName, setRootName] = useState('root');
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const name = useDeferredValue(rootName);
  const result = useMemo(
    () => convertJsonToXml(text, { rootName: name.trim(), indent: style === 'pretty' ? indent : null, declaration }),
    [text, name, style, indent, declaration],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.xml) : ''), [ok]);
  const notes = ok
    ? [
        ok.wrapped ? `The JSON is not one object with a single key, so it is inside <${ok.root}>.` : null,
        renamedNote(ok.renamed),
      ].filter((note) => note !== null)
    : [];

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
        <SwitchRow label="XML declaration" value={declaration} onChange={setDeclaration} />
        <OptionRow label="Root element">
          <TextInput
            accessibilityLabel="Root element name"
            value={rootName}
            onChangeText={setRootName}
            placeholder="root"
            placeholderTextColor={colors.textSecondary}
            returnKeyType="done"
            {...literalTextInput}
            style={[styles.rootInput, largeText && stackedField, { color: colors.text }]}
          />
        </OptionRow>
      </Section>

      <Section title="JSON" footer={MAPPING}>
        <TextInput
          accessibilityLabel="JSON to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste JSON"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{result.message}</SectionFooter> : null}
      {notes.length > 0 ? <SectionFooter>{notes.join('\n')}</SectionFooter> : null}

      {/* Above the result, which can be many screens long. */}
      <ButtonRow>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy XML'}
          disabled={!ok}
          onPress={() => ok && copy('output', ok.xml)}
        />
      </ButtonRow>

      {ok ? (
        <Section
          title="XML"
          footer={shown === ok.xml ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', ok.xml)} />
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
  rootInput: {
    flex: 1,
    minHeight: 44,
    marginLeft: 16,
    paddingHorizontal: 6,
    fontFamily: monoFont,
    fontSize: 15,
    textAlign: 'right',
  },
});
