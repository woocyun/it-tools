import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { textStatistics, type TextStatistics } from './statistics';

/** Counts are shown with commas and copied as plain digits. */
function rows(statistics: TextStatistics): { label: string; count: number }[] {
  return [
    { label: 'Characters', count: statistics.characters },
    { label: 'Without whitespace', count: statistics.charactersWithoutWhitespace },
    { label: 'Words', count: statistics.words },
    { label: 'Sentences', count: statistics.sentences },
    { label: 'Lines', count: statistics.lines },
    { label: 'Paragraphs', count: statistics.paragraphs },
    { label: 'UTF-8 bytes', count: statistics.bytes },
  ];
}

export function TextStatisticsScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();
  const statistics = useMemo(() => textStatistics(input), [input]);

  return (
    <Screen>
      <Section title="Text">
        <TextInput
          accessibilityLabel="Text to count"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste text"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section
        title="Statistics"
        footer="Words are separated by spaces, and each Chinese or Japanese character counts as one. Paragraphs are separated by blank lines. Sentences are an estimate.">
        {rows(statistics).map((row) => (
          <ValueRow
            key={row.label}
            label={row.label}
            value={row.count.toLocaleString('en-US')}
            copied={copiedKey === row.label}
            onCopy={() => copy(row.label, String(row.count))}
          />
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
    fontFamily: monoFont,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
  },
});
