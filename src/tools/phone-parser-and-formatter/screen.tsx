import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { deviceRegion, parsePhone, type CountryCode, type PhoneDetails, type PhoneResult } from './phone';
import { RegionPicker } from './region-picker';

// A number from Ofcom's range reserved for drama, so it reaches no one.
const EXAMPLE = '+44 118 496 0000 ext. 12';

function Status({ result, editing }: { result: PhoneResult; editing: boolean }) {
  switch (result.state) {
    case 'empty':
      return (
        <SectionFooter>
          Numbers without a plus sign are read as numbers of the default country. Spaces, dashes, dots, brackets, a
          leading 00 or 011 and extensions such as ext. 12 or x12 are fine. What you type is not stored or sent.
        </SectionFooter>
      );
    case 'incomplete':
      return editing ? <SectionFooter>{result.progress}</SectionFooter> : <SectionFooter danger>{result.error}</SectionFooter>;
    case 'invalid':
      return <SectionFooter danger>{result.error}</SectionFooter>;
    case 'parsed':
      return <ParsedStatus details={result.details} editing={editing} />;
  }
}

function ParsedStatus({ details, editing }: { details: PhoneDetails; editing: boolean }) {
  const prefix = details.internationalPrefix ? ` The leading ${details.internationalPrefix} was read as a plus sign.` : '';
  if (details.valid) return <SectionFooter>Valid for {details.regionLabel}.{prefix}</SectionFooter>;
  return (
    <SectionFooter danger={!editing}>
      {editing ? 'Not a valid number yet.' : 'Not valid: the length is possible, but the number is in no range in use.'}
      {prefix}
    </SectionFooter>
  );
}

function yesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export function PhoneParserAndFormatterScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState(false);
  const [country, setCountry] = useState<CountryCode>(deviceRegion);
  const { copiedKey, copy } = useCopy();
  const result = parsePhone(input, country);
  // While typing, a number that is not valid yet is usually unfinished: its partial formats would only flicker.
  const details = result.state === 'parsed' && (result.details.valid || !editing) ? result.details : null;

  const formats = details
    ? [
        { key: 'e164', label: 'E.164', value: details.e164 },
        { key: 'international', label: 'International', value: details.international },
        { key: 'national', label: 'National', value: details.national },
        { key: 'rfc3966', label: 'RFC 3966', value: details.rfc3966 },
      ]
    : [];

  const facts = details
    ? [
        { key: 'possible', label: 'Possible', value: yesNo(details.possible) },
        { key: 'valid', label: 'Valid', value: yesNo(details.valid) },
        { key: 'country', label: 'Country', value: details.regionLabel },
        { key: 'calling', label: 'Calling code', value: details.callingCode },
        { key: 'nationalNumber', label: 'National number', value: details.nationalNumber },
        { key: 'type', label: 'Type', value: details.type ?? 'Unknown' },
        ...(details.extension ? [{ key: 'extension', label: 'Extension', value: details.extension }] : []),
      ]
    : [];

  return (
    <Screen>
      <Section footer={<Status result={result} editing={editing} />}>
        <RegionPicker value={country} onChange={setCountry} />
        <TextInput
          accessibilityLabel="Phone number"
          value={input}
          onChangeText={setInput}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          placeholder="Phone number"
          placeholderTextColor={colors.textSecondary}
          {...literalTextInput}
          keyboardType="phone-pad"
          textContentType="none"
          autoComplete="off"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button variant="secondary" title="Example" disabled={input === EXAMPLE} onPress={() => setInput(EXAMPLE)} />
      </View>

      {details ? (
        <>
          <Section
            title="Formats"
            footer={details.extension ? 'E.164 has no room for an extension, so it is left out there.' : undefined}>
            {formats.map((format) => (
              <ValueRow
                key={format.key}
                label={format.label}
                value={format.value}
                layout="stacked"
                copied={copiedKey === format.key}
                onCopy={() => copy(format.key, format.value)}
              />
            ))}
          </Section>

          <Section
            title="Details"
            footer="Valid means the number is in a range its country uses, by the metadata of Google's libphonenumber. It does not mean the number is in service.">
            {facts.map((fact) => (
              <ValueRow
                key={fact.key}
                label={fact.label}
                value={fact.value}
                copied={copiedKey === fact.key}
                onCopy={() => copy(fact.key, fact.value)}
              />
            ))}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: monoFont,
    fontSize: 17,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
