import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { PartRow, UrlPartsSections } from '@/components/url-parts';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';
import { inspectUrl, type Inspection } from '@/url/inspect';

const PLACEHOLDER = 'https://example.com/path?q=1';
const EXAMPLE = 'https://user:secret@example.com:8080/docs/caf%C3%A9?lang=en&tag=a&tag=b+c#intro';

function Status({ inspection, editing }: { inspection: Inspection; editing: boolean }) {
  switch (inspection.status) {
    case 'empty':
      return <SectionFooter>Text without a scheme is read as an https URL. What you type is not stored or sent.</SectionFooter>;
    case 'incomplete':
      return <SectionFooter danger={!editing}>{inspection.message}</SectionFooter>;
    case 'invalid':
      return <SectionFooter danger>{inspection.message}</SectionFooter>;
    case 'parsed':
      return inspection.assumedScheme ? (
        <SectionFooter>No scheme was given, so https:// is assumed.</SectionFooter>
      ) : (
        <SectionFooter>Read as browsers read it, following the WHATWG URL Standard.</SectionFooter>
      );
  }
}

export function UrlParserScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState(false);
  const { copiedKey, copy } = useCopy();
  const inspection = inspectUrl(input);
  const parts = inspection.status === 'parsed' ? inspection.parts : null;

  return (
    <Screen>
      <Section title="URL" footer={<Status inspection={inspection} editing={editing} />}>
        {/* Multiline so that a long URL wraps and stays in view. Return closes the keyboard. */}
        <TextInput
          accessibilityLabel="URL to parse"
          value={input}
          onChangeText={setInput}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          placeholder={PLACEHOLDER}
          placeholderTextColor={colors.textSecondary}
          multiline
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button variant="secondary" title="Example" disabled={input === EXAMPLE} onPress={() => setInput(EXAMPLE)} />
      </View>

      {parts ? (
        <>
          <Section title="Normalized" footer="The URL as a browser writes it out.">
            <PartRow
              label="URL"
              value={parts.href}
              copied={copiedKey === 'href'}
              onCopy={() => copy('href', parts.href)}
            />
          </Section>

          <UrlPartsSections parts={parts} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
