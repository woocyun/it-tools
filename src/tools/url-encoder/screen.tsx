import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { ResultSection } from '@/components/result-section';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { percentDecode, percentEncode, type EncodeScope } from '@/encoding/percent';
import { monoFont, useTheme } from '@/theme';

type Mode = 'encode' | 'decode';

const MODES = [
  { value: 'encode', label: 'Encode' },
  { value: 'decode', label: 'Decode' },
] as const;

const SCOPES = [
  { value: 'component', label: 'Component' },
  { value: 'url', label: 'Whole URL' },
] as const;

const SCOPE_FOOTERS: Readonly<Record<EncodeScope, string>> = {
  component:
    'For one piece of a URL, such as a path segment or a query value. Everything is escaped except letters, digits and - . _ ~',
  url: 'For a complete URL. The characters that give it its structure, such as : / ? # & =, are kept, and so are escapes already in it.',
};

export function UrlEncoderScreen() {
  const colors = useTheme();
  const [mode, setMode] = useState<Mode>('encode');
  const [scope, setScope] = useState<EncodeScope>('component');
  const [plus, setPlus] = useState(false);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  const encoding = mode === 'encode';
  const result =
    input === ''
      ? null
      : encoding
        ? ({ ok: true, value: percentEncode(input, scope, plus) } as const)
        : percentDecode(input, plus);

  function swap() {
    if (!result?.ok) return;
    setInput(result.value);
    setMode(encoding ? 'decode' : 'encode');
  }

  return (
    <Screen>
      <Section title="Direction">
        <OptionRow label="Mode">
          <SegmentedControl label="Mode" options={MODES} value={mode} onChange={setMode} />
        </OptionRow>
      </Section>

      <Section
        title={encoding ? 'Text' : 'Encoded text'}
        footer={
          encoding
            ? 'Escaped as UTF-8.'
            : 'Escapes are read as UTF-8. Text that is not escaped is left as it is.'
        }>
        <TextInput
          accessibilityLabel={encoding ? 'Text to encode' : 'Text to decode'}
          value={input}
          onChangeText={setInput}
          placeholder={encoding ? 'Type or paste text' : 'Paste encoded text'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result && !result.ok ? <SectionFooter danger>{result.error}</SectionFooter> : null}

      <ButtonRow>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button title={encoding ? 'Decode result' : 'Encode result'} disabled={!result?.ok} onPress={swap} />
      </ButtonRow>

      {result?.ok ? (
        <ResultSection
          title={encoding ? 'Encoded' : 'Decoded'}
          value={result.value}
          copied={copiedKey === 'output'}
          onCopy={() => copy('output', result.value)}
        />
      ) : null}

      <Section title="Options" footer={encoding ? SCOPE_FOOTERS[scope] : undefined}>
        {encoding ? (
          <OptionRow label="Scope">
            <SegmentedControl label="Scope" options={SCOPES} value={scope} onChange={setScope} />
          </OptionRow>
        ) : null}
        {encoding && scope === 'component' ? (
          <SwitchRow label="Space as +" value={plus} onChange={setPlus} />
        ) : !encoding ? (
          <SwitchRow label="+ as space" value={plus} onChange={setPlus} />
        ) : null}
      </Section>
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
