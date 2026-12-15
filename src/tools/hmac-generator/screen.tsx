import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { EXPO_ALGORITHMS } from '../hash-text/expo-algorithms';
import {
  DIGEST_BYTES,
  DIGEST_ENCODINGS,
  formatDigest,
  HASH_ALGORITHMS,
  type DigestEncoding,
  type HashAlgorithm,
} from '../hash-text/hash';
import { hmacText, type DigestBytes } from './hmac';

const ALGORITHMS = HASH_ALGORITHMS.map((algorithm) => ({ value: algorithm, label: algorithm }));

// expo-crypto's type rules out bytes in shared memory, which these never are.
const digestBytes: DigestBytes = async (algorithm, data) =>
  new Uint8Array(await Crypto.digest(EXPO_ALGORITHMS[algorithm], data as Uint8Array<ArrayBuffer>));

type HmacState = { hex: string } | { error: string };

export function HmacGeneratorScreen() {
  const colors = useTheme();
  const [message, setMessage] = useState('');
  const [key, setKey] = useState('');
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>('SHA-256');
  const [encoding, setEncoding] = useState<DigestEncoding>('hex');
  const [hmac, setHmac] = useState<HmacState | null>(null);
  const { copiedKey, copy } = useCopy();

  useEffect(() => {
    let current = true;
    hmacText(algorithm, key, message, digestBytes).then(
      (hex) => current && setHmac({ hex }),
      (error: unknown) => current && setHmac({ error: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      current = false;
    };
  }, [algorithm, key, message]);

  const formatted = hmac && 'hex' in hmac ? formatDigest(hmac.hex, encoding) : null;

  return (
    <Screen>
      <Section title="Message" footer="Signed as UTF-8, exactly as typed, including spaces and line breaks.">
        <TextInput
          accessibilityLabel="Message to sign"
          value={message}
          onChangeText={setMessage}
          placeholder="Type or paste the message"
          placeholderTextColor={colors.textSecondary}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          style={[styles.input, styles.message, { color: colors.text }]}
        />
      </Section>

      <Section title="Secret key" footer="Used as UTF-8 text. A key written in hex or Base64 is not decoded.">
        <TextInput
          accessibilityLabel="Secret key"
          value={key}
          onChangeText={setKey}
          placeholder="Type or paste the key"
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          clearButtonMode="while-editing"
          style={[styles.input, styles.key, { color: colors.text }]}
        />
      </Section>

      <Section title="Options">
        <OptionRow label="Hash function">
          <MenuButton label="Hash function" options={ALGORITHMS} value={algorithm} onChange={setAlgorithm} />
        </OptionRow>
        <OptionRow label="Encoding">
          <SegmentedControl label="Encoding" options={DIGEST_ENCODINGS} value={encoding} onChange={setEncoding} />
        </OptionRow>
      </Section>

      {hmac && 'error' in hmac ? (
        <SectionFooter danger>Could not compute the HMAC: {hmac.error}</SectionFooter>
      ) : formatted !== null ? (
        <Section title="HMAC" footer={`HMAC-${algorithm}, ${DIGEST_BYTES[algorithm]} bytes.`}>
          <ValueRow value={formatted} copied={copiedKey === 'hmac'} onCopy={() => copy('hmac', formatted)} />
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  message: {
    minHeight: 104,
    maxHeight: 240,
    paddingTop: 14,
    paddingBottom: 14,
    textAlignVertical: 'top',
  },
  key: {
    height: 48,
  },
});
