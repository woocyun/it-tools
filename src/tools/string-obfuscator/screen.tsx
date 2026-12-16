import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  applyPreset,
  defaultOptions,
  matchingPreset,
  obfuscate,
  type MaskLength,
  type ObfuscateOptions,
  type PresetId,
} from './obfuscate';

const PRESET_OPTIONS = [
  { value: 'api-key', label: 'Key' },
  { value: 'card', label: 'Card' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
] as const;

const PRESET_FOOTERS: Record<PresetId, string> = {
  'api-key': 'API key or token: the first 4 and last 4 characters stay visible.',
  card: 'Card number: only the last 4 digits stay visible, and the spaces are kept.',
  email: 'Email: the first letter of the name and the whole domain stay visible.',
  phone: 'Phone number: the last 2 digits stay visible, and the spaces and dashes are kept. Set the end to 4 to show more.',
};

type MaskChoice = '*' | '\u2022' | 'x' | '#' | 'custom';

const MASK_OPTIONS: readonly { value: MaskChoice; label: string }[] = [
  { value: '*', label: '*' },
  { value: '\u2022', label: '\u2022' },
  { value: 'x', label: 'x' },
  { value: '#', label: '#' },
  { value: 'custom', label: 'Other' },
];

const LENGTH_OPTIONS = [
  { value: 'original', label: 'Same' },
  { value: 'fixed', label: 'Fixed' },
] as const;

const MAX_VISIBLE = 64;
const MAX_FIXED = 32;

const DISPLAY_ONLY =
  'For display only: this is not encryption. The hidden characters cannot be recovered from the result, but the ' +
  'visible ones do reveal part of the secret, and keeping the original length reveals how long it is.';

export function StringObfuscatorScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<Omit<ObfuscateOptions, 'mask'>>(defaultOptions);
  const [maskChoice, setMaskChoice] = useState<MaskChoice>('*');
  const [customMask, setCustomMask] = useState('');
  const { copiedKey, copy } = useCopy();

  const mask = maskChoice === 'custom' ? customMask : maskChoice;
  const fullOptions: ObfuscateOptions = { ...options, mask };
  const preset = matchingPreset(fullOptions);

  const text = useDeferredValue(input);
  const result = useMemo(
    () => (text === '' ? null : obfuscate(text, { ...options, mask })),
    [text, options, mask],
  );

  function update<K extends keyof ObfuscateOptions>(key: K, value: ObfuscateOptions[K]) {
    setOptions((current) => ({ ...current, [key]: value }));
  }

  const notes: string[] = [];
  if (result && result.tooShort > 0) {
    const several = result.tooShort > 1;
    const lines = options.eachLine && /[\r\n]/.test(text);
    const what = several ? `${result.tooShort} lines are` : lines ? 'One line is' : 'The text is';
    notes.push(
      `${what} too short to keep ${options.keepStart} at the start and ${options.keepEnd} at the end visible and ` +
        `still hide something, so ${several ? 'they are' : 'it is'} hidden completely.`,
    );
  }
  if (result && result.hidden === 0 && result.tooShort === 0) notes.push('Nothing was hidden.');

  return (
    <Screen>
      <Section title="Text">
        <TextInput
          accessibilityLabel="Text to obfuscate"
          value={input}
          onChangeText={setInput}
          placeholder="Paste a key, card number, email or phone number"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result ? (
        <Section title="Result" footer={notes.length > 0 ? notes.join(' ') : undefined}>
          <ValueRow value={result.text} copied={copiedKey === 'result'} onCopy={() => copy('result', result.text)} />
        </Section>
      ) : null}
      <SectionFooter>{DISPLAY_ONLY}</SectionFooter>

      <Section title="Preset" footer={preset ? PRESET_FOOTERS[preset] : 'Custom settings.'}>
        <View style={styles.presets}>
          <SegmentedControl<PresetId | 'custom'>
            label="Preset"
            options={PRESET_OPTIONS}
            value={preset ?? 'custom'}
            onChange={(id) => {
              if (id !== 'custom') setOptions((current) => applyPreset({ ...current, mask }, id));
            }}
          />
        </View>
      </Section>

      <Section title="Options">
        <OptionRow label="Visible at start">
          <Stepper
            label="Visible at start"
            value={options.keepStart}
            min={0}
            max={MAX_VISIBLE}
            onChange={(value) => update('keepStart', value)}
          />
        </OptionRow>
        <OptionRow label="Visible at end">
          <Stepper
            label="Visible at end"
            value={options.keepEnd}
            min={0}
            max={MAX_VISIBLE}
            onChange={(value) => update('keepEnd', value)}
          />
        </OptionRow>
        <OptionRow label="Mask character">
          <MenuButton label="Mask character" options={MASK_OPTIONS} value={maskChoice} onChange={setMaskChoice} />
        </OptionRow>
        {maskChoice === 'custom' ? (
          <OptionRow label="Custom mask">
            <TextInput
              accessibilityLabel="Custom mask character"
              value={customMask}
              onChangeText={setCustomMask}
              placeholder="*"
              placeholderTextColor={colors.textSecondary}
              {...literalTextInput}
              returnKeyType="done"
              style={[styles.mask, largeText && stackedField, { color: colors.text }]}
            />
          </OptionRow>
        ) : null}
        <OptionRow label="Length">
          <SegmentedControl<MaskLength>
            label="Length"
            options={LENGTH_OPTIONS}
            value={options.length}
            onChange={(value) => update('length', value)}
          />
        </OptionRow>
        {options.length === 'fixed' ? (
          <OptionRow label="Mask characters">
            <Stepper
              label="Mask characters"
              value={options.fixedCount}
              min={1}
              max={MAX_FIXED}
              onChange={(value) => update('fixedCount', value)}
            />
          </OptionRow>
        ) : null}
        <SwitchRow
          label="Keep spaces and separators"
          value={options.keepSeparators}
          onChange={(value) => update('keepSeparators', value)}
        />
        <SwitchRow
          label="Keep email domain"
          value={options.keepEmailDomain}
          onChange={(value) => update('keepEmailDomain', value)}
        />
        <SwitchRow label="Each line separately" value={options.eachLine} onChange={(value) => update('eachLine', value)} />
      </Section>
      <SectionFooter>
        {`Characters are counted as you see them, so an emoji or accented letter counts as one. Separators are spaces, line breaks and - . @ : /; when kept they are not counted. ${
          options.length === 'fixed'
            ? 'Fixed length writes the same number of mask characters whatever the length hidden, and drops the separators inside the hidden part.'
            : 'Same length writes one mask character for each hidden one.'
        } The custom mask uses only its first character.`}
      </SectionFooter>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>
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
  presets: {
    padding: 8,
  },
  mask: {
    flex: 1,
    minHeight: 44,
    paddingLeft: 14,
    paddingRight: 6,
    fontFamily: monoFont,
    fontSize: 17,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
  },
});
