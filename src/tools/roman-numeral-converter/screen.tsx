import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { convert, romanParts } from './roman';

export function RomanNumeralConverterScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  const result = input.trim() === '' ? null : convert(input);

  return (
    <Screen>
      <Section
        title="Number or Roman numeral"
        footer="A whole number from 1 to 3,999, or a Roman numeral in either case. The direction is worked out from what you type.">
        <TextInput
          accessibilityLabel="Number or Roman numeral"
          value={input}
          onChangeText={setInput}
          placeholder="1994 or MCMXCIV"
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result && !result.ok ? (
        <SectionFooter danger>{result.error}</SectionFooter>
      ) : result ? (
        <>
          {result.from === 'number' ? (
            <Section title="Roman numeral">
              <ValueRow value={result.roman} copied={copiedKey === 'result'} onCopy={() => copy('result', result.roman)} />
            </Section>
          ) : (
            <Section
              title="Number"
              footer={
                result.written === result.roman
                  ? undefined
                  : `${result.written} is the older, additive way of writing it, as on some clock faces. The standard form is ${result.roman}.`
              }>
              <ValueRow
                value={String(result.value)}
                copied={copiedKey === 'result'}
                onCopy={() => copy('result', String(result.value))}
              />
            </Section>
          )}

          <Section title="Parts" footer="The standard form, one decimal place at a time.">
            {romanParts(result.value).map((part) => (
              <ValueRow
                key={part.roman}
                label={part.roman}
                value={String(part.value)}
                copied={copiedKey === part.roman}
                onCopy={() => copy(part.roman, String(part.value))}
              />
            ))}
          </Section>
        </>
      ) : null}

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
