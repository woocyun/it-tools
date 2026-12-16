import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { ResultSection } from '@/components/result-section';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';

import { decodeText, encodeText, type Base64Variant } from './convert';

type Mode = 'encode' | 'decode';

const MODES = [
  { value: 'encode', label: 'Encode' },
  { value: 'decode', label: 'Decode' },
] as const;

const VARIANTS = [
  { value: 'standard', label: 'Standard' },
  { value: 'url-safe', label: 'URL-safe' },
] as const;

type Output = { title: string; value: string; footer?: string } | { error: string };

function convert(mode: Mode, input: string, variant: Base64Variant): Output {
  if (mode === 'encode') {
    return {
      title: 'Base64',
      value: encodeText(input, variant),
      footer:
        variant === 'standard'
          ? 'Uses + and / and ends with = padding.'
          : 'Uses - and _ in place of + and /, with no = padding, as in URLs and JSON Web Tokens.',
    };
  }
  const result = decodeText(input);
  if (!result.ok) return { error: result.error };
  if (result.kind === 'text') return { title: 'Text', value: result.value };
  return {
    title: 'Bytes',
    value: result.value,
    footer:
      result.byteCount === 1
        ? 'The decoded byte is not UTF-8 text, so it is shown as hex.'
        : `The ${result.byteCount} decoded bytes are not UTF-8 text, so they are shown as hex.`,
  };
}

export function Base64TextScreen() {
  const colors = useTheme();
  const [mode, setMode] = useState<Mode>('encode');
  const [variant, setVariant] = useState<Base64Variant>('standard');
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  const output = input === '' ? null : convert(mode, input, variant);
  const canSwap = output !== null && !('error' in output) && output.title !== 'Bytes';

  function swap() {
    if (!output || 'error' in output) return;
    setInput(output.value);
    setMode(mode === 'encode' ? 'decode' : 'encode');
  }

  return (
    <Screen>
      <Section title="Direction">
        <OptionRow label="Mode">
          <SegmentedControl label="Mode" options={MODES} value={mode} onChange={setMode} />
        </OptionRow>
      </Section>

      <Section
        title={mode === 'encode' ? 'Text' : 'Base64'}
        footer={
          mode === 'encode'
            ? 'Encoded as UTF-8.'
            : 'Either alphabet, with or without padding. Spaces and line breaks are ignored.'
        }>
        <TextInput
          accessibilityLabel={mode === 'encode' ? 'Text to encode' : 'Base64 to decode'}
          value={input}
          onChangeText={setInput}
          placeholder={mode === 'encode' ? 'Type or paste text' : 'Paste Base64'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {output && 'error' in output ? <SectionFooter danger>{output.error}</SectionFooter> : null}

      <ButtonRow>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button title={mode === 'encode' ? 'Decode result' : 'Encode result'} disabled={!canSwap} onPress={swap} />
      </ButtonRow>

      {output && !('error' in output) ? (
        <ResultSection
          title={output.title}
          value={output.value}
          footer={output.footer}
          copied={copiedKey === 'output'}
          onCopy={() => copy('output', output.value)}
        />
      ) : null}

      {mode === 'encode' ? (
        <Section title="Options">
          <OptionRow label="Alphabet">
            <SegmentedControl label="Alphabet" options={VARIANTS} value={variant} onChange={setVariant} />
          </OptionRow>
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
