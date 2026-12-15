import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { letterCases, wordCases, type CaseResult } from './cases';
import { preview } from './preview';

const CUT_NOTE = 'Long results show only their start. Copying takes all of it.';

/** Results with something in them, each with the part that fits on screen. */
function shown(results: CaseResult[]) {
  return results.filter((result) => result.value !== '').map((result) => ({ ...result, shown: preview(result.value) }));
}

export function CaseConverterScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted sixteen ways.
  const text = useDeferredValue(input);
  const results = useMemo(() => {
    if (text.trim() === '') return null;
    return { letters: shown(letterCases(text)), words: shown(wordCases(text)) };
  }, [text]);
  const cut = results !== null && [...results.letters, ...results.words].some((result) => result.shown !== result.value);

  function rows(items: ReturnType<typeof shown>) {
    return items.map((result) => (
      <ValueRow
        key={result.id}
        label={result.name}
        layout="stacked"
        value={result.shown}
        copied={copiedKey === result.id}
        onCopy={() => copy(result.id, result.value)}
      />
    ));
  }

  return (
    <Screen>
      <Section title="Text">
        <TextInput
          accessibilityLabel="Text to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste text"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {results && results.letters.length > 0 ? (
        <Section
          title="Letters"
          footer={
            'Only the letters change. Spaces, punctuation and line breaks stay as typed.' +
            (cut && results.words.length === 0 ? ` ${CUT_NOTE}` : '')
          }>
          {rows(results.letters)}
        </Section>
      ) : null}

      {results && results.words.length > 0 ? (
        <Section
          title="Words"
          footer={
            'Words are split at spaces, punctuation and changes from lowercase to uppercase, and an acronym ends before ' +
            'its last capital. Digits join the letters before them, or after them at the start of a word. Each line ' +
            'is converted on its own.' +
            (cut ? ` ${CUT_NOTE}` : '')
          }>
          {rows(results.words)}
        </Section>
      ) : null}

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
