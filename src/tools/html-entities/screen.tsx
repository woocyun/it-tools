import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { ResultSection } from '@/components/result-section';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';

import { decodeEntities, encodeEntities, type EscapeScope, type ReferenceStyle } from './html-entities';

type Mode = 'encode' | 'decode';

const MODES = [
  { value: 'encode', label: 'Encode' },
  { value: 'decode', label: 'Decode' },
] as const;

const SCOPES = [
  { value: 'required', label: 'Required' },
  { value: 'non-ascii', label: 'Non-ASCII too' },
] as const;

const STYLES = [
  { value: 'named', label: 'Named' },
  { value: 'decimal', label: 'Decimal' },
  { value: 'hex', label: 'Hex' },
] as const;

const STYLE_FOOTERS: Readonly<Record<ReferenceStyle, string>> = {
  named: 'Characters outside ASCII are written by name where HTML has one, such as &eacute; for é, and by number otherwise.',
  decimal: 'Characters outside ASCII are written as decimal references, such as &#233; for é.',
  hex: 'Characters outside ASCII are written as hexadecimal references, such as &#xE9; for é.',
};

const DECODE_FOOTER =
  'Reads every named reference in the HTML Standard, and decimal and hexadecimal ones, as a browser does in the text of a page.';

function optionsFooter(scope: EscapeScope, style: ReferenceStyle): string {
  const required = 'Escapes & < > " and \' so the text shows as it is in HTML.';
  return scope === 'required' ? `${required} Everything else is kept.` : `${required} ${STYLE_FOOTERS[style]}`;
}

export function HtmlEntitiesScreen() {
  const colors = useTheme();
  const [mode, setMode] = useState<Mode>('encode');
  const [scope, setScope] = useState<EscapeScope>('required');
  const [style, setStyle] = useState<ReferenceStyle>('named');
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  const encoding = mode === 'encode';
  const result = input === '' ? null : encoding ? encodeEntities(input, scope, style) : decodeEntities(input);

  function swap() {
    if (result === null) return;
    setInput(result);
    setMode(encoding ? 'decode' : 'encode');
  }

  return (
    <Screen>
      <Section title="Direction">
        <OptionRow label="Mode">
          <SegmentedControl label="Mode" options={MODES} value={mode} onChange={setMode} />
        </OptionRow>
      </Section>

      <Section title={encoding ? 'Text' : 'HTML'} footer={encoding ? undefined : DECODE_FOOTER}>
        <TextInput
          accessibilityLabel={encoding ? 'Text to escape' : 'HTML to unescape'}
          value={input}
          onChangeText={setInput}
          placeholder={encoding ? 'Type or paste text' : 'Paste text with entities, such as &amp;'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <ButtonRow>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button title={encoding ? 'Decode result' : 'Encode result'} disabled={result === null} onPress={swap} />
      </ButtonRow>

      {result !== null ? (
        <ResultSection
          title={encoding ? 'Escaped' : 'Unescaped'}
          value={result}
          copied={copiedKey === 'output'}
          onCopy={() => copy('output', result)}
        />
      ) : null}

      {encoding ? (
        <Section title="Options" footer={optionsFooter(scope, style)}>
          <OptionRow label="Escape">
            <SegmentedControl label="Escape" options={SCOPES} value={scope} onChange={setScope} />
          </OptionRow>
          {scope === 'non-ascii' ? (
            <OptionRow label="Write as">
              <SegmentedControl label="Write as" options={STYLES} value={style} onChange={setStyle} />
            </OptionRow>
          ) : null}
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
});
