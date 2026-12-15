import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';

import { convertDockerRun } from './docker-run-to-compose';

const INPUT_FOOTER =
  'Quotes, backslashes and lines ending in \\ are read as a shell reads them. Several commands, on their own lines ' +
  'or joined by &&, each become a service. Variables are kept for Compose to fill in.';

export function DockerRunToComposeScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long command does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const result = useMemo(() => convertDockerRun(text), [text]);
  const ok = result.kind === 'ok' ? result : null;
  const notes = result.kind === 'empty' ? [] : result.notes;
  const shown = useMemo(() => (ok ? preview(ok.yaml) : ''), [ok]);

  return (
    <Screen>
      <Section title="docker run" footer={INPUT_FOOTER}>
        <TextInput
          accessibilityLabel="docker run command to convert"
          value={input}
          onChangeText={setInput}
          placeholder="docker run -d -p 8080:80 nginx"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{result.message}</SectionFooter> : null}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy YAML'}
          disabled={!ok}
          onPress={() => ok && copy('output', ok.yaml)}
        />
      </View>

      {ok ? (
        <Section
          title="compose.yaml"
          footer={shown === ok.yaml ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', ok.yaml)} />
        </Section>
      ) : null}

      {notes.length > 0 ? (
        <Section title="Notes">
          {notes.map((note) => (
            <Text key={note} style={[styles.note, { color: colors.text }]}>
              {note}
            </Text>
          ))}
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
  note: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    lineHeight: 20,
  },
});
