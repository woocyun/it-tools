import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';

import { convertJsonToToml, describeNote } from './json-to-toml';

const OPTIONS_FOOTER =
  'Small tables inline writes short objects of plain values as { x = 1, y = 2 } instead of [sections]. ' +
  'Multi-line strings writes text with line breaks between """ quotes, on several lines.';

const INPUT_FOOTER =
  'The JSON must be an object. Objects become [tables] and arrays of objects [[arrays of tables]], with values ' +
  'before sections as TOML requires. TOML has no null: object members that are null are left out, and null in an ' +
  'array is refused. Integers beyond 64 bits become strings. Strings that look like dates stay strings.';

export function JsonToTomlScreen() {
  const colors = useTheme();
  const [inlineSmallTables, setInlineSmallTables] = useState(false);
  const [multilineStrings, setMultilineStrings] = useState(true);
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const result = useMemo(
    () => convertJsonToToml(text, { inlineSmallTables, multilineStrings }),
    [text, inlineSmallTables, multilineStrings],
  );
  const ok = result.kind === 'ok' ? result : null;
  const shown = useMemo(() => (ok ? preview(ok.toml) : ''), [ok]);

  return (
    <Screen>
      <Section title="Options" footer={OPTIONS_FOOTER}>
        <SwitchRow label="Small tables inline" value={inlineSmallTables} onChange={setInlineSmallTables} />
        <SwitchRow label="Multi-line strings" value={multilineStrings} onChange={setMultilineStrings} />
      </Section>

      <Section title="JSON" footer={INPUT_FOOTER}>
        <TextInput
          accessibilityLabel="JSON to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste a JSON object"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'error' ? <SectionFooter danger>{result.message}</SectionFooter> : null}
      {ok?.notes.map((note) => <SectionFooter key={note}>{describeNote(note)}</SectionFooter>)}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy TOML'}
          disabled={!ok || ok.toml === ''}
          onPress={() => ok && copy('output', ok.toml)}
        />
      </View>

      {ok && ok.toml !== '' ? (
        <Section
          title="TOML"
          footer={shown === ok.toml ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', ok.toml)} />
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
