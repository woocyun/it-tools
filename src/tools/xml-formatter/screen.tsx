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
import type { Indent } from '@/xml/print';

import { formatXml, keptNote, problemText } from './xml-formatter';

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

export function XmlFormatterScreen() {
  const colors = useTheme();
  const [style, setStyle] = useState<Style>('pretty');
  const [indent, setIndent] = useState<Indent>('2');
  const [collapseEmpty, setCollapseEmpty] = useState(false);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be formatted.
  const text = useDeferredValue(input);
  const result = useMemo(
    () => formatXml(text, { indent: style === 'pretty' ? indent : null, collapseEmpty }),
    [text, style, indent, collapseEmpty],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.output) : ''), [ok]);
  const warnings = result.kind === 'empty' ? [] : result.warnings;
  const kept = ok ? keptNote(ok.keptAsWritten) : null;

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
        <SwitchRow label="Collapse empty elements" value={collapseEmpty} onChange={setCollapseEmpty} />
      </Section>

      <Section title="XML">
        <TextInput
          accessibilityLabel="XML to format"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste XML"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{problemText(result.error)}</SectionFooter> : null}
      {warnings.length > 0 ? (
        <SectionFooter>{warnings.map((warning) => `Warning: ${problemText(warning)}`).join('\n')}</SectionFooter>
      ) : null}

      {ok ? (
        <Section title="Summary">
          <ValueRow
            label="Root element"
            value={`<${ok.root}>`}
            copied={copiedKey === 'root'}
            onCopy={() => copy('root', ok.root)}
          />
          <ValueRow
            label="Elements"
            value={ok.elements.toLocaleString('en-US')}
            copied={copiedKey === 'elements'}
            onCopy={() => copy('elements', String(ok.elements))}
          />
        </Section>
      ) : null}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy result'}
          disabled={!ok}
          onPress={() => ok && copy('output', ok.output)}
        />
      </View>

      {ok ? (
        <Section
          title={style === 'pretty' ? 'Formatted' : 'Minified'}
          footer={[kept, shown === ok.output ? null : 'Only the start is shown. Copying takes all of it.']
            .filter(Boolean)
            .join('\n\n') || undefined}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', ok.output)} />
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
