import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  DEFAULT_MIN_LENGTH,
  MIN_LENGTH_RANGE,
  numeronymText,
  WELL_KNOWN,
  type NumeronymOptions,
} from './numeronym';

const SPLITS = [
  { value: 'parts', label: 'Each part' },
  { value: 'whole', label: 'Whole word' },
] as const;

const PARTS_FOOTER =
  'Each part of a hyphenated or camelCase word gets its own numeronym: state-of-the-art becomes s3e-of-the-art ' +
  'and KubernetesCluster becomes K8sC5r.';
const WHOLE_FOOTER =
  'A hyphenated or camelCase word gets one numeronym, its hyphens counted as characters: state-of-the-art ' +
  'becomes s14t and KubernetesCluster becomes K15r.';

export function NumeronymGeneratorScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [split, setSplit] = useState<NumeronymOptions['split']>('parts');
  const [minLength, setMinLength] = useState(DEFAULT_MIN_LENGTH);
  const { copiedKey, copy } = useCopy();

  const text = useDeferredValue(input);
  const result = useMemo(
    () => (text.trim() === '' ? null : numeronymText(text, { split, minLength })),
    [text, split, minLength],
  );

  const shortNote =
    result && result.short > 0
      ? `${result.short === 1 ? 'One word was' : `${result.short} words were`} kept as typed: shorter than ${minLength} characters.`
      : undefined;

  return (
    <Screen>
      <Section title="Text">
        <TextInput
          accessibilityLabel="Text to turn into numeronyms"
          value={input}
          onChangeText={setInput}
          placeholder="internationalization"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result && result.changed > 0 ? (
        <Section title="Numeronym" footer={shortNote}>
          <ValueRow value={result.text} copied={copiedKey === 'result'} onCopy={() => copy('result', result.text)} />
        </Section>
      ) : result ? (
        <SectionFooter>
          {`No word is long enough to shorten: words need at least ${minLength} characters and a letter.`}
        </SectionFooter>
      ) : null}

      <Section title="Options" footer={split === 'parts' ? PARTS_FOOTER : WHOLE_FOOTER}>
        <OptionRow label="Hyphens and camelCase">
          <SegmentedControl label="Hyphenated and camelCase words" options={SPLITS} value={split} onChange={setSplit} />
        </OptionRow>
        <OptionRow label="Shorten words from">
          <Stepper
            label="Minimum word length"
            value={minLength}
            min={MIN_LENGTH_RANGE.min}
            max={MIN_LENGTH_RANGE.max}
            onChange={setMinLength}
          />
        </OptionRow>
      </Section>
      <SectionFooter>
        {`Each word becomes its first character, the number of characters between, and its last character. ` +
          `Words shorter than ${minLength} characters, and numbers, are kept as they are. Emoji and accented ` +
          `letters count as one character.`}
      </SectionFooter>

      <Section title="Well-known numeronyms" footer="Tap one to try its word.">
        {WELL_KNOWN.map((item) => (
          <Pressable
            key={item.numeronym}
            accessibilityRole="button"
            accessibilityLabel={`${item.numeronym}, ${item.word}, ${item.meaning}`}
            accessibilityHint="Puts the word in the text field"
            onPress={() => setInput(item.word)}
            style={({ pressed }) => [styles.example, pressed && { backgroundColor: colors.separator }]}>
            <Text style={[styles.exampleNumeronym, { color: colors.text }]}>{item.numeronym}</Text>
            <View style={styles.exampleText}>
              <Text style={[styles.exampleWord, { color: colors.text }]}>{item.word}</Text>
              <Text style={[styles.exampleMeaning, { color: colors.textSecondary }]}>{item.meaning}</Text>
            </View>
          </Pressable>
        ))}
      </Section>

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
    fontSize: 16,
    textAlignVertical: 'top',
  },
  example: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  exampleNumeronym: {
    width: 56,
    fontFamily: monoFont,
    fontSize: 17,
    fontWeight: '600',
  },
  exampleText: {
    flex: 1,
    gap: 2,
  },
  exampleWord: {
    fontSize: 16,
  },
  exampleMeaning: {
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
  },
});
