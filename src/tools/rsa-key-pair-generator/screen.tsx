import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceDigestBytes, deviceRandomBytes } from '@/crypto/device';
import { CancelledError } from '@/crypto/prime';
import { monoFont, useTheme } from '@/theme';

import { fingerprintLine, opensshFingerprint, opensshPublicKey, privateKeyPem, publicKeyPem } from './formats';
import { DEFAULT_KEY_SIZE, generateRsaKey, KEY_SIZES, type KeySize, type RsaPrivateKey, type RsaProgress } from './rsa';


const SIZE_OPTIONS = KEY_SIZES.map((size) => ({ value: String(size) as `${KeySize}`, label: String(size) }));

const SIZE_NOTES: Record<KeySize, string> = {
  2048: 'The usual size today, accepted everywhere.',
  3072: 'About 128-bit security, as NIST advises for use past 2030.',
  4096: 'The largest. Takes about ten times as long as 2048 to generate, often close to a minute.',
};

const PRIVACY_NOTE =
  "Generated on this device from its secure random source. The private key is not sent anywhere and not saved: it " +
  'is discarded when you leave this screen, and leaves the device only if you copy it.';

type GeneratedKey = {
  key: RsaPrivateKey;
  privatePem: string;
  publicPem: string;
  fingerprint: string;
  seconds: number;
};

type State =
  | { kind: 'idle' }
  | { kind: 'running'; bits: KeySize; progress: RsaProgress | null; seconds: number }
  | { kind: 'done'; result: GeneratedKey }
  | { kind: 'error'; message: string };

/** Lets the UI handle touches and draw between candidates. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function formatSeconds(seconds: number): string {
  return seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.round(seconds)} s`;
}

/** A long value with its name and a copy button above it, so the button stays in reach. */
function KeyBlock({
  label,
  value,
  copied,
  onCopy,
  scrolls,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
  /** Keeps lines whole and scrolls sideways, for PEM, whose 64-character lines are wider than a phone. */
  scrolls?: boolean;
}) {
  const colors = useTheme();
  return (
    <View style={styles.block}>
      <View style={styles.blockHeader}>
        <Text style={[styles.blockLabel, { color: colors.textSecondary }]}>{label}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Copy ${label}`}
          onPress={onCopy}
          hitSlop={8}
          style={({ pressed }) => [styles.copyButton, pressed && styles.pressed]}>
          <SymbolView name={copied ? 'checkmark' : 'doc.on.doc'} size={15} tintColor={colors.accent} weight="medium" />
          <Text style={[styles.copyText, { color: colors.accent }]}>{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      </View>
      {scrolls ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.blockScroll}>
          <Text selectable style={[styles.blockValue, { color: colors.text }]}>
            {value.trimEnd()}
          </Text>
        </ScrollView>
      ) : (
        <Text selectable style={[styles.blockValue, { color: colors.text }]}>
          {value.trimEnd()}
        </Text>
      )}
    </View>
  );
}

export function RsaKeyPairGeneratorScreen() {
  const colors = useTheme();
  const [size, setSize] = useState<KeySize>(DEFAULT_KEY_SIZE);
  const [comment, setComment] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const { copiedKey, copy } = useCopy();
  // Each run gets a number; a run stops as soon as it is no longer the latest, or the screen has gone.
  const latest = useRef(0);

  useEffect(() => {
    const runs = latest;
    return () => {
      // Leaving the screen stops a run in progress; its key is never shown or kept.
      runs.current++;
    };
  }, []);

  async function generate() {
    const run = ++latest.current;
    const bits = size;
    const started = Date.now();
    const elapsed = () => (Date.now() - started) / 1000;
    setState({ kind: 'running', bits, progress: null, seconds: 0 });
    try {
      await pause();
      const key = await generateRsaKey(bits, {
        randomBytes: deviceRandomBytes,
        pause,
        isCancelled: () => run !== latest.current,
        onProgress: (progress) => setState({ kind: 'running', bits, progress, seconds: elapsed() }),
      });
      const seconds = elapsed();
      const result: GeneratedKey = {
        key,
        privatePem: privateKeyPem(key),
        publicPem: publicKeyPem(key),
        fingerprint: await opensshFingerprint(key, deviceDigestBytes),
        seconds,
      };
      if (run === latest.current) setState({ kind: 'done', result });
    } catch (error) {
      if (run !== latest.current) return;
      if (error instanceof CancelledError) setState({ kind: 'idle' });
      else setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  }

  function cancel() {
    latest.current++;
    setState({ kind: 'idle' });
  }

  const running = state.kind === 'running';
  const result = state.kind === 'done' ? state.result : null;
  const sshLine = result ? opensshPublicKey(result.key, comment) : '';

  return (
    <Screen>
      <Section title="Key" footer={SIZE_NOTES[size]}>
        <OptionRow label="Size in bits">
          <SegmentedControl
            label="Key size in bits"
            options={SIZE_OPTIONS}
            value={String(size) as `${KeySize}`}
            onChange={(value) => setSize(Number(value) as KeySize)}
          />
        </OptionRow>
        <ValueRow label="Public exponent" value="65537" copied={copiedKey === 'e'} onCopy={() => copy('e', '65537')} />
      </Section>

      <Section title="Comment" footer="Ends the OpenSSH public key line, usually naming the key's owner or device.">
        <TextInput
          {...literalTextInput}
          accessibilityLabel="OpenSSH key comment, optional"
          value={comment}
          onChangeText={setComment}
          placeholder="Optional, such as you@laptop"
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        {running ? (
          <Button title="Cancel" variant="secondary" onPress={cancel} />
        ) : (
          <Button title={result ? 'Generate another key pair' : 'Generate key pair'} onPress={generate} />
        )}
      </View>
      <SectionFooter>{PRIVACY_NOTE}</SectionFooter>

      {state.kind === 'running' ? (
        <Section
          title="Generating"
          footer="Finding two large random primes takes a while: each candidate is tested until one is prime.">
          <View style={styles.progress} accessible accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.textSecondary} />
            <Text style={[styles.progressLabel, { color: colors.text }]}>
              {`${state.bits}-bit key: prime ${state.progress?.prime ?? 1} of 2`}
            </Text>
            <Text style={[styles.progressValue, { color: colors.textSecondary }]}>
              {`${state.progress?.candidates ?? 0} tested, ${formatSeconds(state.seconds)}`}
            </Text>
          </View>
        </Section>
      ) : null}

      {state.kind === 'error' ? <SectionFooter danger>{state.message}</SectionFooter> : null}

      {result ? (
        <>
          <Section
            title={`${result.key.bits}-bit public key`}
            footer={`Generated in ${formatSeconds(result.seconds)}. The OpenSSH line goes in authorized_keys.`}>
            <KeyBlock
              label="OpenSSH"
              value={sshLine}
              copied={copiedKey === 'ssh'}
              onCopy={() => copy('ssh', `${sshLine}\n`)}
            />
            <ValueRow
              label="Fingerprint, as ssh-keygen -l prints it"
              value={fingerprintLine(result.key.bits, result.fingerprint, comment)}
              layout="stacked"
              copied={copiedKey === 'fingerprint'}
              onCopy={() => copy('fingerprint', result.fingerprint)}
            />
            <KeyBlock
              label="PEM (SubjectPublicKeyInfo)"
              value={result.publicPem}
              scrolls
              copied={copiedKey === 'public'}
              onCopy={() => copy('public', result.publicPem)}
            />
          </Section>

          <Section
            title="Private key"
            footer={
              <SectionFooter danger>
                Anyone with this key can sign in or decrypt as you. Copy it only into a file or password manager you
                trust; it is gone once you leave this screen.
              </SectionFooter>
            }>
            <KeyBlock
              label="PEM (PKCS #8)"
              value={result.privatePem}
              scrolls
              copied={copiedKey === 'private'}
              onCopy={() => copy('private', result.privatePem)}
            />
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 17,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  progressLabel: {
    flex: 1,
    fontSize: 16,
  },
  progressValue: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  block: {
    paddingLeft: 14,
    paddingRight: 10,
    paddingTop: 6,
    paddingBottom: 12,
    gap: 6,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
  },
  blockLabel: {
    fontSize: 13,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    minHeight: 36,
  },
  pressed: {
    opacity: 0.5,
  },
  copyText: {
    fontSize: 15,
    fontWeight: '600',
  },
  blockScroll: {
    paddingRight: 4,
  },
  blockValue: {
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 15,
  },
});
