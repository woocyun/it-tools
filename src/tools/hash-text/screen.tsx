import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { EXPO_ALGORITHMS } from '@/crypto/device';
import {
  DIGEST_ENCODINGS,
  formatDigest,
  digestText,
  type DigestEncoding,
  type DigestHex,
  type HashResult,
} from '@/crypto/hash';
import { monoFont, useTheme } from '@/theme';

const digestHex: DigestHex = (algorithm, text) =>
  Crypto.digestStringAsync(EXPO_ALGORITHMS[algorithm], text, {
    encoding: Crypto.CryptoEncoding.HEX,
  });

type HashState = { text: string; results: HashResult[] } | { text: string; error: string };

export function HashTextScreen() {
  const colors = useTheme();
  const [text, setText] = useState('');
  const [encoding, setEncoding] = useState<DigestEncoding>('hex');
  const [hashed, setHashed] = useState<HashState | null>(null);
  const { copiedKey, copy } = useCopy();

  useEffect(() => {
    let current = true;
    digestText(text, digestHex).then(
      (results) => current && setHashed({ text, results }),
      (error: unknown) =>
        current && setHashed({ text, error: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      current = false;
    };
  }, [text]);

  return (
    <Screen>
      <Section title="Text" footer="Hashed as UTF-8, exactly as typed, including spaces and line breaks.">
        <TextInput
          accessibilityLabel="Text to hash"
          value={text}
          onChangeText={setText}
          placeholder="Type or paste text"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section title="Options">
        <OptionRow label="Encoding">
          <SegmentedControl label="Encoding" options={DIGEST_ENCODINGS} value={encoding} onChange={setEncoding} />
        </OptionRow>
      </Section>

      {hashed && 'error' in hashed ? (
        <SectionFooter danger>Could not hash the text: {hashed.error}</SectionFooter>
      ) : hashed ? (
        <Section
          title="Digests"
          footer="MD5 and SHA-1 are broken for security use. Use them only to match existing checksums.">
          {hashed.results.map(({ algorithm, value }) => {
            const formatted = formatDigest(value, encoding);
            return (
              <ValueRow
                key={algorithm}
                label={algorithm}
                layout="stacked"
                value={formatted}
                copied={copiedKey === algorithm}
                onCopy={() => copy(algorithm, formatted)}
              />
            );
          })}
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
});
