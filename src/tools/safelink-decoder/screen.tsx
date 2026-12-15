import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { PartRow, UrlPartsSections } from '@/components/url-parts';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';
import { inspectUrl } from '@/url/inspect';

import { FORMAT_NAMES, unwrapLink, type UnwrapResult, type UnwrapStep } from './safelink';

const PLACEHOLDER = 'https://nam12.safelinks.protection.outlook.com/?url=...';

/** A made-up Safe Link around a Google redirect. */
const EXAMPLE =
  'https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fwww.google.com%2Furl%3Fq%3Dhttps%253A%252F%252Fdocs.example.com%252Fq3%252Freport%253Fid%253D42%2526lang%253Den%2523summary%26sa%3DD%26source%3Deditors%26ust%3D1765800000000000%26usg%3DAOvVaw1abcDEF' +
  '&data=05%7C02%7Cjane.doe%40example.org%7C1a2b3c4d5e6f47a8b9c0d1e2f3a4b5c6%7C00000000aaaa4bbbbcccc111122223333%7C0%7C0%7C639013968000000000%7CUnknown%7CTWFpbGZsb3d8eyJFbXB0eU1hcGkiOnRydWV9%7C0%7C%7C%7C' +
  '&sdata=Zm9vYmFyYmF6cXV4AbCdEf%2Bg%3D&reserved=0';

function Status({ result }: { result: UnwrapResult }) {
  switch (result.status) {
    case 'empty':
      return (
        <SectionFooter>
          Paste a link rewritten by Microsoft Safe Links, Proofpoint URL Defense or a Google redirect. Nothing is opened
          or sent.
        </SectionFooter>
      );
    case 'unrecognized':
      return <SectionFooter>{result.message}</SectionFooter>;
    case 'malformed':
      return <SectionFooter danger>{result.message}</SectionFooter>;
    case 'unwrapped':
      return (
        <SectionFooter>
          {result.steps.length === 1 ? 'Unwrapped one layer.' : `Unwrapped ${result.steps.length} layers, one inside the other.`}
        </SectionFooter>
      );
  }
}

function StepSection({ step, index, keyPrefix }: { step: UnwrapStep; index: number; keyPrefix: string }) {
  const { copiedKey, copy } = useCopy();
  const row = (key: string, label: string, value: string, note?: string) => (
    <PartRow
      key={key}
      label={label}
      value={value === '' ? null : value}
      empty="Empty"
      note={note}
      copied={copiedKey === key}
      onCopy={() => copy(key, value)}
    />
  );
  return (
    <Section title={`Layer ${index + 1}: ${FORMAT_NAMES[step.format]}`}>
      {row(`${keyPrefix}-host`, 'Wrapping host', step.host)}
      {row(`${keyPrefix}-output`, 'Link inside', step.output)}
      {step.addresses.map((address, addressIndex) =>
        row(`${keyPrefix}-address-${addressIndex}`, 'Address in data', address, "Usually the recipient's address."),
      )}
      {step.params.map((param, paramIndex) => row(`${keyPrefix}-param-${paramIndex}`, param.name, param.value, param.note))}
    </Section>
  );
}

export function SafelinkDecoderScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();
  const result = unwrapLink(input);
  const steps = result.status === 'unwrapped' || result.status === 'malformed' ? result.steps : [];
  const url = result.status === 'unwrapped' ? result.url : null;
  const inspection = url === null ? null : inspectUrl(url);

  return (
    <Screen>
      <Section title="Rewritten link" footer={<Status result={result} />}>
        {/* Multiline so that a long link wraps and stays in view. Return closes the keyboard. */}
        <TextInput
          accessibilityLabel="Rewritten link to decode"
          value={input}
          onChangeText={setInput}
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

      {url !== null ? (
        <Section
          title="Original link"
          footer="Decoding only reads the link: it does not check whether the destination is safe. Check the host name below before you open it.">
          <PartRow label="URL" value={url} empty="Empty" copied={copiedKey === 'url'} onCopy={() => copy('url', url)} />
        </Section>
      ) : null}

      {inspection?.status === 'parsed' ? (
        <UrlPartsSections parts={inspection.parts} />
      ) : inspection !== null && inspection.status !== 'empty' ? (
        <SectionFooter danger>The original link is not a valid URL, so it cannot be split into parts. {inspection.message}</SectionFooter>
      ) : null}

      {steps.map((step, index) => (
        // Keyed by position and input, so a copy check mark does not move to another layer.
        <StepSection key={`${index}-${step.input}`} step={step} index={index} keyPrefix={`step-${index}`} />
      ))}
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
