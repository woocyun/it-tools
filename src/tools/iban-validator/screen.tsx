import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { checkIban, type Iban, type IbanResult } from './iban';

const EXAMPLE = 'GB82 WEST 1234 5698 7654 32';

function parts(iban: Iban): { label: string; value: string }[] {
  return [
    { label: 'Country', value: `${iban.country} (${iban.countryCode})` },
    { label: 'Check digits', value: iban.checkDigits },
    { label: 'BBAN', value: iban.bban },
    { label: 'Bank', value: iban.bank },
    ...(iban.branch === null ? [] : [{ label: 'Branch', value: iban.branch }]),
    { label: 'Account', value: iban.account },
  ];
}

function Status({ result, editing }: { result: IbanResult; editing: boolean }) {
  switch (result.state) {
    case 'empty':
      return (
        <SectionFooter>Spaces, hyphens and lowercase letters are fine. What you type is not stored or sent.</SectionFooter>
      );
    case 'incomplete':
      return editing ? <SectionFooter>{result.progress}</SectionFooter> : <SectionFooter danger>{result.error}</SectionFooter>;
    case 'invalid':
      return <SectionFooter danger>{result.error}</SectionFooter>;
    case 'valid':
      return <SectionFooter>Valid: this IBAN is well formed. That does not mean the account exists.</SectionFooter>;
  }
}

export function IbanValidatorScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState(false);
  const { copiedKey, copy } = useCopy();
  const result = checkIban(input);

  return (
    <Screen>
      <Section title="IBAN" footer={<Status result={result} editing={editing} />}>
        {/* Multiline so that a long IBAN wraps and stays in view. Return closes the keyboard. */}
        <TextInput
          accessibilityLabel="IBAN to check"
          value={input}
          onChangeText={setInput}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          placeholder={EXAMPLE}
          placeholderTextColor={colors.textSecondary}
          multiline
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          {...literalTextInput}
          autoCapitalize="characters"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.state === 'valid' ? (
        <>
          <Section title="Formatted">
            <ValueRow
              label="In groups of four"
              value={result.iban.grouped}
              layout="stacked"
              copied={copiedKey === 'grouped'}
              onCopy={() => copy('grouped', result.iban.grouped)}
            />
            <ValueRow
              label="Without spaces"
              value={result.iban.electronic}
              layout="stacked"
              copied={copiedKey === 'electronic'}
              onCopy={() => copy('electronic', result.iban.electronic)}
            />
          </Section>

          <Section
            title="Parts"
            footer="The BBAN is the account number in the country's own format. Some countries put check digits of their own in it, which can be part of the account shown here.">
            {parts(result.iban).map((part) => (
              <ValueRow
                key={part.label}
                label={part.label}
                value={part.value}
                copied={copiedKey === part.label}
                onCopy={() => copy(part.label, part.value)}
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
