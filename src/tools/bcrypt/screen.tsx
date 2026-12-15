import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceRandomBytes } from '@/crypto/device';
import { monoFont, useTheme } from '@/theme';

import {
  checkPassword,
  DEFAULT_COST,
  formatDuration,
  hashPassword,
  lengthWarning,
  MAX_COST,
  MIN_COST,
  parseHash,
} from './bcrypt';

type Mode = 'hash' | 'compare';

const MODES = [
  { value: 'hash', label: 'Hash' },
  { value: 'compare', label: 'Compare' },
] as const;

/**
 * A one-time code is the only content type for which iOS offers neither saved passwords nor
 * contact details, and the ASCII keyboard leaves out the email keyboard's saved addresses.
 */
const passwordInput = {
  ...literalTextInput,
  autoComplete: 'off',
  textContentType: 'oneTimeCode',
  keyboardType: 'ascii-capable',
  passwordRules: '',
} as const;

const SAFETY = 'Hashing runs on this device. Nothing you type here is saved or sent.';

type HashResult = { hash: string; cost: number; milliseconds: number };
type CompareResult = { match: boolean; cost: number; milliseconds: number } | { error: string };

/**
 * The password lives only in this screen's state: it is not saved, logged or sent, and iOS is
 * asked neither to save it nor to fill in a saved one.
 */
export function BcryptScreen() {
  const colors = useTheme();
  const { copiedKey, copy } = useCopy();
  const [mode, setMode] = useState<Mode>('hash');
  const [showPassword, setShowPassword] = useState(false);

  const [password, setPassword] = useState('');
  const [cost, setCost] = useState(DEFAULT_COST);
  const [hashResult, setHashResult] = useState<HashResult | null>(null);
  /** The last hash's time, kept when the password changes so it can estimate other costs. */
  const [timing, setTiming] = useState<{ cost: number; milliseconds: number } | null>(null);

  const [comparePassword, setComparePassword] = useState('');
  const [hashInput, setHashInput] = useState('');
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null);

  const [progress, setProgress] = useState<number | null>(null);
  const busy = progress !== null;

  /** Each run takes a number; a run whose inputs changed since it started is thrown away. */
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );

  const activePassword = mode === 'hash' ? password : comparePassword;
  const warning = lengthWarning(activePassword);
  const parsed = hashInput.trim() === '' ? null : parseHash(hashInput);

  const startRun = () => {
    run.current += 1;
    setProgress(0);
    return run.current;
  };
  const cancelRun = () => {
    run.current += 1;
    setProgress(null);
  };

  const onHash = () => {
    const id = startRun();
    // The first slice runs straight away, so wait a frame for the busy state to be drawn.
    setTimeout(() => {
      if (run.current === id) runHash(id);
    }, 16);
  };

  const runHash = (id: number) => {
    const started = Date.now();
    hashPassword(password, cost, deviceRandomBytes, (fraction) => {
      if (run.current === id) setProgress(fraction);
    }).then(
      (hash) => {
        if (run.current !== id) return;
        const milliseconds = Date.now() - started;
        setHashResult({ hash, cost, milliseconds });
        setTiming({ cost, milliseconds });
        setProgress(null);
      },
      () => {
        if (run.current === id) setProgress(null);
      },
    );
  };

  const onCompare = () => {
    const id = startRun();
    setTimeout(() => {
      if (run.current === id) runCompare(id);
    }, 16);
  };

  const runCompare = (id: number) => {
    const started = Date.now();
    checkPassword(comparePassword, hashInput, (fraction) => {
      if (run.current === id) setProgress(fraction);
    }).then(
      (result) => {
        if (run.current !== id) return;
        setCompareResult(
          result.ok
            ? { match: result.match, cost: result.hash.cost, milliseconds: Date.now() - started }
            : { error: result.error },
        );
        setProgress(null);
      },
      () => {
        if (run.current !== id) return;
        setCompareResult({ error: 'This hash could not be checked.' });
        setProgress(null);
      },
    );
  };

  const busyTitle = `Working\u2026 ${Math.round((progress ?? 0) * 100)}%`;

  /** A guess for the chosen cost from the last measured hash: each step doubles the time. */
  const estimate =
    timing && timing.cost !== cost
      ? `About ${formatDuration(timing.milliseconds * 2 ** (cost - timing.cost))} at cost ${cost} on this device, from the last hash.`
      : null;

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Mode">
          <SegmentedControl
            label="Mode"
            options={MODES}
            value={mode}
            onChange={(next) => {
              cancelRun();
              setMode(next);
            }}
          />
        </OptionRow>
      </Section>

      {mode === 'hash' ? (
        <>
          <Section title="Password">
            <PasswordField
              value={password}
              shown={showPassword}
              onToggle={() => setShowPassword((shown) => !shown)}
              onChange={(text) => {
                cancelRun();
                setPassword(text);
                setHashResult(null);
              }}
            />
          </Section>
          {warning ? <SectionFooter danger>{warning}</SectionFooter> : null}

          <Section
            title="Cost"
            footer={
              'Bcrypt runs 2 to the power of the cost rounds, so each step doubles the time: cost 11 takes twice as long as 10. ' +
              (estimate ?? 'Pick the highest cost your server can afford on every login.')
            }>
            <OptionRow label="Cost factor">
              <Stepper
                label="Cost factor"
                value={cost}
                min={MIN_COST}
                max={MAX_COST}
                onChange={(next) => {
                  cancelRun();
                  setCost(next);
                }}
              />
            </OptionRow>
          </Section>

          <View style={styles.actions}>
            <Button title={busy ? busyTitle : 'Hash'} disabled={busy} onPress={onHash} />
          </View>

          {hashResult ? (
            <Section
              title="Hash"
              footer={`Took ${formatDuration(hashResult.milliseconds)} at cost ${hashResult.cost}, with a random 16-byte salt. Hashing again gives a different hash that matches the same password.`}>
              <ValueRow
                layout="stacked"
                value={hashResult.hash}
                copied={copiedKey === 'hash'}
                onCopy={() => copy('hash', hashResult.hash)}
              />
            </Section>
          ) : null}
        </>
      ) : (
        <>
          <Section title="Password">
            <PasswordField
              value={comparePassword}
              shown={showPassword}
              onToggle={() => setShowPassword((shown) => !shown)}
              onChange={(text) => {
                cancelRun();
                setComparePassword(text);
                setCompareResult(null);
              }}
            />
          </Section>
          {warning ? <SectionFooter danger>{warning}</SectionFooter> : null}

          <Section title="Hash" footer="A $2a$, $2b$ or $2y$ hash, 60 characters long.">
            <TextInput
              accessibilityLabel="Bcrypt hash"
              value={hashInput}
              onChangeText={(text) => {
                cancelRun();
                setHashInput(text);
                setCompareResult(null);
              }}
              placeholder="$2b$10$..."
              placeholderTextColor={colors.textSecondary}
              multiline
              {...literalTextInput}
              autoComplete="off"
              // With a password field on screen, iOS offers saved logins in any plain text field too.
              textContentType="oneTimeCode"
              style={[styles.input, styles.multiline, { color: colors.text }]}
            />
          </Section>
          {parsed && !parsed.ok ? <SectionFooter danger>{parsed.error}</SectionFooter> : null}

          <View style={styles.actions}>
            <Button
              title={busy ? busyTitle : 'Compare'}
              disabled={busy || !parsed?.ok}
              onPress={onCompare}
            />
          </View>

          {compareResult && 'match' in compareResult ? (
            <Section
              title="Result"
              footer={`Took ${formatDuration(compareResult.milliseconds)} at cost ${compareResult.cost}.`}>
              <View
                accessible
                accessibilityLabel={compareResult.match ? 'Match' : 'No match'}
                style={styles.resultRow}>
                <SymbolView
                  name={compareResult.match ? 'checkmark.circle.fill' : 'xmark.circle.fill'}
                  size={24}
                  tintColor={compareResult.match ? colors.accent : colors.danger}
                />
                <Text style={[styles.resultText, { color: colors.text }]}>
                  {compareResult.match ? 'The password matches the hash.' : 'The password does not match the hash.'}
                </Text>
              </View>
            </Section>
          ) : null}
          {compareResult && 'error' in compareResult ? (
            <SectionFooter danger>{compareResult.error}</SectionFooter>
          ) : null}
        </>
      )}

      <SectionFooter>
        {`Bcrypt reads at most 72 bytes of the password in UTF-8 and ignores the rest. ${SAFETY}`}
      </SectionFooter>
    </Screen>
  );
}

/** A password field, hidden until the eye button shows it. */
function PasswordField({
  value,
  onChange,
  shown,
  onToggle,
}: {
  value: string;
  onChange: (text: string) => void;
  shown: boolean;
  onToggle: () => void;
}) {
  const colors = useTheme();
  return (
    <View style={styles.passwordRow}>
      <TextInput
        accessibilityLabel="Password"
        value={value}
        onChangeText={onChange}
        placeholder="Password"
        placeholderTextColor={colors.textSecondary}
        secureTextEntry={!shown}
        {...passwordInput}
        style={[styles.input, styles.passwordInput, { color: colors.text }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown ? 'Hide password' : 'Show password'}
        hitSlop={8}
        onPress={onToggle}
        style={styles.eye}>
        <SymbolView name={shown ? 'eye.slash' : 'eye'} size={22} tintColor={colors.accent} />
      </Pressable>
    </View>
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
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
  },
  resultText: {
    flex: 1,
    fontSize: 16,
  },
});
