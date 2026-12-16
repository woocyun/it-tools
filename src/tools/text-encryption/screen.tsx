import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceRandomBytes } from '@/crypto/device';
import { monoFont, useTheme } from '@/theme';

import {
  decryptText,
  DEFAULT_ITERATIONS,
  encryptText,
  type Format,
  inspect,
  isValidIterations,
  OPENSSL_DEFAULT_ITERATIONS,
  STRONG_ITERATIONS,
} from './text-encryption';

type Mode = 'encrypt' | 'decrypt';

const MODES = [
  { value: 'encrypt', label: 'Encrypt' },
  { value: 'decrypt', label: 'Decrypt' },
] as const;

const STRENGTHS = [
  { value: 'standard', label: '100,000' },
  { value: 'strong', label: '600,000' },
] as const;

type Strength = (typeof STRENGTHS)[number]['value'];

const STRENGTH_ITERATIONS: Record<Strength, number> = {
  standard: DEFAULT_ITERATIONS,
  strong: STRONG_ITERATIONS,
};

const FORMATS = [
  { value: 'app', label: 'AES-GCM' },
  { value: 'openssl', label: 'OpenSSL' },
] as const;

/**
 * Of the content types React Native passes on, a one-time code is the only one for which iOS
 * offers no saved passwords, as in the Wi-Fi QR code and basic auth tools.
 */
const passphraseInput = {
  ...literalTextInput,
  autoComplete: 'off',
  textContentType: 'oneTimeCode',
  keyboardType: 'ascii-capable',
  passwordRules: '',
} as const;

const SAFETY =
  'The passphrase cannot be recovered: without it, the text is lost. ' +
  'Everything happens on this device. Nothing you type here is saved or sent.';

const APP_FORMAT =
  'AES-256-GCM with a key from PBKDF2-HMAC-SHA-256 and a random salt and nonce. The result is Base64 of a version ' +
  'byte, the iteration count, the salt, the nonce, then the ciphertext and its tag: any change to it is detected. ' +
  'More iterations slow down guessing the passphrase, and this tool too: 600,000, as OWASP recommends, take about ' +
  'half a minute to encrypt and as long to decrypt.';

const OPENSSL_WARNING =
  'Unauthenticated: OpenSSL\'s AES-256-CBC format cannot reliably detect a wrong passphrase or a changed text. ' +
  'Use it only to exchange text with "openssl enc -d -aes-256-cbc -pbkdf2 -a -A", adding -iter if you change the count.';

const ITERATIONS_RANGE = 'The iteration count must be a whole number from 1 to 10,000,000.';

/** A finished run, with the inputs it was made from, so it is hidden once they change. */
type Outcome = { inputs: string; ok: true; value: string; milliseconds: number } | { inputs: string; ok: false; error: string };

/** Runs `work` and says how long it took, in milliseconds. */
async function timed<T>(work: () => Promise<T>): Promise<{ result: T; milliseconds: number }> {
  const startedAt = Date.now();
  const result = await work();
  return { result, milliseconds: Date.now() - startedAt };
}

function formatSeconds(milliseconds: number): string {
  return (milliseconds / 1000).toFixed(1);
}

/** 600000 as "600,000", without relying on Intl. */
function groupDigits(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+$)/g, ',');
}

function parseIterations(text: string): number {
  return /^\d{1,8}$/.test(text.trim()) ? Number(text.trim()) : NaN;
}

function PassphraseField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const colors = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.passwordRow}>
      <TextInput
        accessibilityLabel="Passphrase"
        value={value}
        onChangeText={onChange}
        placeholder="Passphrase"
        placeholderTextColor={colors.textSecondary}
        secureTextEntry={!shown}
        {...passphraseInput}
        style={[styles.input, styles.passwordInput, { color: colors.text }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown ? 'Hide passphrase' : 'Show passphrase'}
        hitSlop={8}
        onPress={() => setShown((current) => !current)}
        style={styles.eye}>
        <SymbolView name={shown ? 'eye.slash' : 'eye'} size={22} tintColor={colors.accent} />
      </Pressable>
    </View>
  );
}

function IterationsField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const colors = useTheme();
  const largeText = useLargeText();
  return (
    <OptionRow label="Iterations">
      <TextInput
        accessibilityLabel="PBKDF2 iterations"
        value={value}
        onChangeText={onChange}
        keyboardType="number-pad"
        {...{ autoCorrect: false, spellCheck: false }}
        style={[styles.iterations, largeText && stackedField, { color: colors.text }]}
      />
    </OptionRow>
  );
}

/** A spinner and a label with the seconds since it appeared. */
function Busy({ label }: { label: string }) {
  const colors = useTheme();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(timer);
  }, []);
  return (
    <View style={styles.busy} accessibilityLiveRegion="polite">
      <ActivityIndicator />
      <Text style={[styles.busyText, { color: colors.textSecondary }]}>
        {label} {seconds} s
      </Text>
    </View>
  );
}

/**
 * The text and passphrase live only in this screen's state: they are not saved, logged or sent.
 * Deriving the key is slow on purpose, so it runs on a button press, in slices that keep the
 * screen responsive, never on each keystroke.
 */
export function TextEncryptionScreen() {
  const colors = useTheme();
  const [mode, setMode] = useState<Mode>('encrypt');
  const [format, setFormat] = useState<Format>('app');
  const [strength, setStrength] = useState<Strength>('standard');
  const [plaintext, setPlaintext] = useState('');
  const [encrypted, setEncrypted] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [opensslIterations, setOpensslIterations] = useState(String(OPENSSL_DEFAULT_ITERATIONS));
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const run = useRef(0);
  const { copiedKey, copy } = useCopy();

  const inspection = encrypted.trim() === '' ? null : inspect(encrypted);
  const usesOpenssl = mode === 'encrypt' ? format === 'openssl' : inspection?.ok === true && inspection.format === 'openssl';
  const iterations = usesOpenssl
    ? parseIterations(opensslIterations)
    : mode === 'encrypt'
      ? STRENGTH_ITERATIONS[strength]
      : inspection?.ok && inspection.format === 'app'
        ? inspection.iterations
        : DEFAULT_ITERATIONS;
  const iterationsValid = !usesOpenssl || isValidIterations(iterations, 'openssl');

  const inputs = JSON.stringify(
    mode === 'encrypt'
      ? [mode, format, plaintext, passphrase, iterations]
      : [mode, encrypted.trim(), passphrase, usesOpenssl ? iterations : null],
  );
  const current = outcome?.inputs === inputs ? outcome : null;

  const canRun =
    !busy &&
    passphrase !== '' &&
    iterationsValid &&
    (mode === 'encrypt' ? plaintext !== '' : inspection?.ok === true);

  async function start() {
    const id = ++run.current;
    setBusy(true);
    let next: Outcome;
    try {
      if (mode === 'encrypt') {
        const { result, milliseconds } = await timed(() =>
          encryptText(plaintext, passphrase, { format, iterations, random: deviceRandomBytes }),
        );
        next = { inputs, ok: true, value: result, milliseconds };
      } else {
        const { result, milliseconds } = await timed(() => decryptText(encrypted, passphrase, iterations));
        next = result.ok
          ? { inputs, ok: true, value: result.text, milliseconds }
          : { inputs, ok: false, error: result.error };
      }
    } catch (error) {
      next = { inputs, ok: false, error: error instanceof Error ? error.message : String(error) };
    }
    if (id === run.current) {
      setOutcome(next);
      setBusy(false);
    }
  }

  const formatFooter = usesOpenssl ? OPENSSL_WARNING : APP_FORMAT;

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Mode">
          <SegmentedControl label="Mode" options={MODES} value={mode} onChange={setMode} />
        </OptionRow>
        {mode === 'encrypt' ? (
          <OptionRow label="Format">
            <SegmentedControl label="Format" options={FORMATS} value={format} onChange={setFormat} />
          </OptionRow>
        ) : null}
        {mode === 'encrypt' && !usesOpenssl ? (
          <OptionRow label="Iterations">
            <SegmentedControl label="Iterations" options={STRENGTHS} value={strength} onChange={setStrength} />
          </OptionRow>
        ) : null}
        {mode === 'encrypt' && usesOpenssl ? (
          <IterationsField value={opensslIterations} onChange={setOpensslIterations} />
        ) : null}
      </Section>
      {mode === 'encrypt' ? <SectionFooter danger={usesOpenssl}>{formatFooter}</SectionFooter> : null}
      {mode === 'encrypt' && !iterationsValid ? <SectionFooter danger>{ITERATIONS_RANGE}</SectionFooter> : null}

      {mode === 'encrypt' ? (
        <Section title="Text">
          <TextInput
            accessibilityLabel="Text to encrypt"
            value={plaintext}
            onChangeText={setPlaintext}
            placeholder="Text to encrypt"
            placeholderTextColor={colors.textSecondary}
            multiline
            {...literalTextInput}
            autoComplete="off"
            style={[styles.input, styles.multiline, { color: colors.text }]}
          />
        </Section>
      ) : (
        <Section
          title="Encrypted text"
          footer={
            inspection?.ok && inspection.format === 'app'
              ? `Made by this tool, with ${groupDigits(inspection.iterations)} iterations.`
              : undefined
          }>
          <TextInput
            accessibilityLabel="Encrypted text to decrypt"
            value={encrypted}
            onChangeText={setEncrypted}
            placeholder="Base64 from this tool or openssl"
            placeholderTextColor={colors.textSecondary}
            multiline
            {...literalTextInput}
            autoComplete="off"
            style={[styles.input, styles.multiline, { color: colors.text }]}
          />
        </Section>
      )}
      {mode === 'decrypt' && inspection && !inspection.ok ? (
        <SectionFooter danger>{inspection.error}</SectionFooter>
      ) : null}

      {mode === 'decrypt' && usesOpenssl ? (
        <Section
          title="OpenSSL"
          footer="OpenSSL does not store the iteration count: use the -iter value it was made with, or 10,000.">
          <IterationsField value={opensslIterations} onChange={setOpensslIterations} />
        </Section>
      ) : null}
      {mode === 'decrypt' && usesOpenssl ? <SectionFooter danger>{OPENSSL_WARNING}</SectionFooter> : null}
      {mode === 'decrypt' && !iterationsValid ? <SectionFooter danger>{ITERATIONS_RANGE}</SectionFooter> : null}

      <Section title="Passphrase" footer={SAFETY}>
        <PassphraseField value={passphrase} onChange={setPassphrase} />
      </Section>

      <ButtonRow>
        <Button
          title={busy ? (mode === 'encrypt' ? 'Encrypting\u2026' : 'Decrypting\u2026') : mode === 'encrypt' ? 'Encrypt' : 'Decrypt'}
          disabled={!canRun}
          onPress={() => void start()}
        />
        <Button
          variant="secondary"
          title="Clear"
          disabled={busy || (mode === 'encrypt' ? plaintext === '' && passphrase === '' : encrypted === '' && passphrase === '')}
          onPress={() => {
            if (mode === 'encrypt') setPlaintext('');
            else setEncrypted('');
            setPassphrase('');
          }}
        />
      </ButtonRow>

      {busy ? (
        <Busy label={`Deriving the key with ${groupDigits(iterations)} iterations\u2026`} />
      ) : null}

      {!busy && current && !current.ok ? <SectionFooter danger>{current.error}</SectionFooter> : null}

      {!busy && current?.ok ? (
        <Section
          title={mode === 'encrypt' ? 'Encrypted' : 'Decrypted text'}
          footer={`Took ${formatSeconds(current.milliseconds)} s.${mode === 'encrypt' ? ' Each run gives a different result: all of them decrypt.' : ''}`}>
          <ValueRow
            label={mode === 'encrypt' ? (usesOpenssl ? 'OpenSSL Base64' : 'Base64') : 'Text'}
            layout="stacked"
            value={current.value}
            copied={copiedKey === 'result'}
            onCopy={() => copy('result', current.value)}
          />
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  multiline: {
    minHeight: 104,
    maxHeight: 240,
    textAlignVertical: 'top',
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
  },
  eye: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  iterations: {
    minWidth: 110,
    paddingHorizontal: 8,
    paddingVertical: 10,
    fontFamily: monoFont,
    fontSize: 16,
    textAlign: 'right',
  },
  busy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
  },
  busyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
});
