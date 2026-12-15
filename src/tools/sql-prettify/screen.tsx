import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { KeywordCase } from 'sql-formatter';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';

import { DIALECTS, dialectById, type DialectId } from './dialects';
import { formatSql, problemText, type Indent } from './sql-prettify';

type Style = 'pretty' | 'minified';

const DIALECT_OPTIONS = DIALECTS.map((dialect) => ({ value: dialect.id, label: dialect.label }));

const STYLES = [
  { value: 'pretty', label: 'Pretty' },
  { value: 'minified', label: 'Minified' },
] as const;

const INDENTS = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
  { value: 'tab', label: 'Tab' },
] as const;

const CASES = [
  { value: 'upper', label: 'UPPER' },
  { value: 'lower', label: 'lower' },
  { value: 'preserve', label: 'As written' },
] as const;

export function SqlPrettifyScreen() {
  const colors = useTheme();
  const [dialect, setDialect] = useState<DialectId>('sql');
  const [style, setStyle] = useState<Style>('pretty');
  const [indent, setIndent] = useState<Indent>('2');
  const [keywordCase, setKeywordCase] = useState<KeywordCase>('upper');
  const [removeComments, setRemoveComments] = useState(false);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long query does not wait for each keystroke to be formatted.
  const text = useDeferredValue(input);
  const minify = style === 'minified';
  const result = useMemo(
    () => formatSql(text, { dialect, indent, keywordCase, minify, removeComments }),
    [text, dialect, indent, keywordCase, minify, removeComments],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.output) : ''), [ok]);
  const { parameters } = dialectById(dialect);

  return (
    <Screen>
      <Section
        title="Options"
        footer={
          `Parameters such as ${parameters} are kept as written. ` +
          'Only spaces, line breaks and the case of keywords and data types change.' +
          (keywordCase === 'preserve' ? '' : ' A name that is also a keyword may change case too.')
        }>
        <OptionRow label="Dialect">
          <MenuButton label="Dialect" options={DIALECT_OPTIONS} value={dialect} onChange={setDialect} />
        </OptionRow>
        <OptionRow label="Style">
          <SegmentedControl label="Style" options={STYLES} value={style} onChange={setStyle} />
        </OptionRow>
        {minify ? (
          <SwitchRow label="Remove comments" value={removeComments} onChange={setRemoveComments} />
        ) : (
          <OptionRow label="Indent">
            <SegmentedControl label="Indent" options={INDENTS} value={indent} onChange={setIndent} />
          </OptionRow>
        )}
        <OptionRow label="Keywords">
          <SegmentedControl label="Keywords" options={CASES} value={keywordCase} onChange={setKeywordCase} />
        </OptionRow>
      </Section>

      <Section title="SQL">
        <TextInput
          accessibilityLabel="SQL to format"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste SQL"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{problemText(result.error)}</SectionFooter> : null}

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
          title={minify ? 'Minified' : 'Formatted'}
          footer={
            [
              minify
                ? 'One line per statement. A comment that runs to the end of its line still ends it. ' +
                  'Optimizer hints are kept even when comments are removed.'
                : null,
              shown === ok.output ? null : 'Only the start is shown. Copying takes all of it.',
            ]
              .filter(Boolean)
              .join('\n\n') || undefined
          }>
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
