import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceRandomBytes } from '@/crypto/device';
import { monoFont, useTheme } from '@/theme';

import {
  bytesToHex,
  checkMnemonic,
  entropyToMnemonic,
  generateMnemonic,
  mnemonicToSeed,
  parseEntropyHex,
  WORD_COUNTS,
  type WordCount,
} from './bip39';

type Mode = 'generate' | 'entropy' | 'phrase';

const MODES = [
  { value: 'generate', label: 'Generate' },
  { value: 'entropy', label: 'From entropy' },
  { value: 'phrase', label: 'Check phrase' },
] as const;

const COUNTS = WORD_COUNTS.map((count) => ({ value: String(count) as `${WordCount}`, label: String(count) }));

const DEFAULT_COUNT: WordCount = 12;

const WARNING =
  'A recovery phrase controls the money in any wallet made from it: whoever has the words has the funds. ' +
  'Generate phrases for a real wallet only on a trusted device that is offline.';

const PRIVACY = 'Everything happens on this device. Nothing here is stored or sent.';

const SEED_NOTE =
  'The 512-bit seed a wallet derives its keys from: PBKDF2-HMAC-SHA512 with 2048 iterations, salted with ' +
  '"mnemonic" and the optional passphrase. A different passphrase gives a different seed, and so a different wallet.';

/**
 * Of the content types React Native passes on, a one-time code is the only one for which iOS
 * offers no saved passwords, as in the text encryption tool. The keyboard is the literal one,
 * which keeps other scripts available: BIP39 passphrases may use any characters.
 */
const passphraseInput = {
  ...literalTextInput,
  autoComplete: 'off',
  textContentType: 'oneTimeCode',
  passwordRules: '',
} as const;

/** A derived seed, with the phrase and passphrase it was made from, so it is hidden once they change. */
type SeedOutcome = { inputs: string; seed: string; milliseconds: number } | { inputs: string; error: string };

/** Runs `work` and says how long it took, in milliseconds. */
async function timed<T>(work: () => Promise<T>): Promise<{ result: T; milliseconds: number }> {
  const startedAt = Date.now();
  const result = await work();
  return { result, milliseconds: Date.now() - startedAt };
}

/** Lets React draw a busy state before slow work starts. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 16));
}

/** The words of a phrase, numbered, in rows of three. */
function WordGrid({ words }: { words: readonly string[] }) {
  const colors = useTheme();
  return (
    <View
      style={styles.grid}
      accessible
      accessibilityLabel={words.map((word, index) => `${index + 1}: ${word}`).join(', ')}>
      {words.map((word, index) => (
        <View key={index} style={styles.cell}>
          <Text style={[styles.number, { color: colors.textSecondary }]}>{index + 1}</Text>
          <Text selectable style={[styles.word, { color: colors.text }]}>
            {word}
          </Text>
        </View>
      ))}
    </View>
  );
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
        placeholder="Passphrase (optional)"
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

/** The seed for a valid phrase, derived on a button press rather than on each keystroke. */
function SeedSection({ words }: { words: readonly string[] }) {
  const colors = useTheme();
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<SeedOutcome | null>(null);
  const { copiedKey, copy } = useCopy();

  const inputs = JSON.stringify([words, passphrase]);
  const current = outcome?.inputs === inputs ? outcome : null;

  async function derive() {
    setBusy(true);
    await nextFrame();
    let next: SeedOutcome;
    try {
      const { result, milliseconds } = await timed(() => mnemonicToSeed(words, passphrase));
      next = { inputs, seed: bytesToHex(result), milliseconds };
    } catch (error) {
      next = { inputs, error: error instanceof Error ? error.message : String(error) };
    }
    setOutcome(next);
    setBusy(false);
  }

  return (
    <>
      <Section title="Seed" footer={SEED_NOTE}>
        <PassphraseField value={passphrase} onChange={setPassphrase} />
      </Section>
      <View style={styles.actions}>
        <Button title={busy ? 'Deriving\u2026' : 'Derive seed'} disabled={busy} onPress={() => void derive()} />
      </View>
      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator />
          <Text style={[styles.busyText, { color: colors.textSecondary }]}>{'Deriving the seed\u2026'}</Text>
        </View>
      ) : null}
      {!busy && current && 'error' in current ? <SectionFooter danger>{current.error}</SectionFooter> : null}
      {!busy && current && 'seed' in current ? (
        <Section footer={`Took ${(current.milliseconds / 1000).toFixed(2)} s.`}>
          <ValueRow
            label={passphrase === '' ? 'Seed (hex), no passphrase' : 'Seed (hex), with the passphrase'}
            layout="stacked"
            value={current.seed}
            copied={copiedKey === 'seed'}
            onCopy={() => copy('seed', current.seed)}
          />
        </Section>
      ) : null}
    </>
  );
}

/** A phrase with its entropy, and a button that copies the phrase. */
function PhraseResult({
  words,
  entropy,
  onGenerate,
}: {
  words: readonly string[];
  entropy: Uint8Array;
  /** Shows a Generate button beside the copy button. */
  onGenerate?: () => void;
}) {
  const { copiedKey, copy } = useCopy();
  const phrase = words.join(' ');
  const entropyHex = bytesToHex(entropy);
  return (
    <>
      <Section title={`Phrase, ${words.length} words`}>
        <WordGrid words={words} />
        <ValueRow
          label={`Entropy (hex), ${entropy.length * 8} bits`}
          layout="stacked"
          value={entropyHex}
          copied={copiedKey === 'entropy'}
          onCopy={() => copy('entropy', entropyHex)}
        />
      </Section>
      <View style={styles.actions}>
        <Button
          variant="secondary"
          title={copiedKey === 'phrase' ? 'Copied' : 'Copy phrase'}
          onPress={() => void copy('phrase', phrase)}
        />
        {onGenerate ? <Button title="Generate" onPress={onGenerate} /> : null}
      </View>
    </>
  );
}

function GenerateMode() {
  const [count, setCount] = useState<WordCount>(DEFAULT_COUNT);
  const [generated, setGenerated] = useState(() => generateMnemonic(DEFAULT_COUNT, deviceRandomBytes));

  function generate(next: WordCount) {
    setCount(next);
    setGenerated(generateMnemonic(next, deviceRandomBytes));
  }

  return (
    <>
      <Section title="Options" footer="From the device's secure random source: 128 bits for 12 words, up to 256 for 24.">
        <OptionRow label="Words">
          <SegmentedControl
            label="Words"
            options={COUNTS}
            value={String(count) as `${WordCount}`}
            onChange={(value) => generate(Number(value) as WordCount)}
          />
        </OptionRow>
      </Section>
      <PhraseResult words={generated.words} entropy={generated.entropy} onGenerate={() => generate(count)} />
      <SeedSection words={generated.words} />
    </>
  );
}

function EntropyMode() {
  const colors = useTheme();
  const [text, setText] = useState('');
  const parsed = text.trim() === '' ? null : parseEntropyHex(text);
  const words = parsed?.ok ? entropyToMnemonic(parsed.entropy) : null;

  return (
    <>
      <Section title="Entropy">
        <TextInput
          accessibilityLabel="Entropy in hexadecimal"
          value={text}
          onChangeText={setText}
          placeholder="32 to 64 hex digits"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          autoComplete="off"
          textContentType="oneTimeCode"
          style={[styles.input, styles.multiline, { color: colors.text }]}
        />
      </Section>
      {parsed && !parsed.ok ? <SectionFooter danger>{parsed.error}</SectionFooter> : null}
      {parsed?.ok && words ? (
        <>
          <PhraseResult words={words} entropy={parsed.entropy} />
          <SeedSection words={words} />
        </>
      ) : null}
    </>
  );
}

function PhraseMode() {
  const colors = useTheme();
  const [text, setText] = useState('');
  const check = text.trim() === '' ? null : checkMnemonic(text);

  return (
    <>
      <Section title="Phrase">
        <TextInput
          accessibilityLabel="Recovery phrase to check"
          value={text}
          onChangeText={setText}
          placeholder="Type or paste 12 to 24 words"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          autoComplete="off"
          textContentType="oneTimeCode"
          style={[styles.input, styles.multiline, { color: colors.text }]}
        />
      </Section>
      {check && !check.ok ? (
        <View style={styles.problems} accessibilityLiveRegion="polite">
          {check.unknown.map((entry) => (
            <SectionFooter key={entry.position} danger>
              {`Word ${entry.position}, \u201c${entry.word}\u201d, is not in the list. Did you mean \u201c${entry.suggestion}\u201d?`}
            </SectionFooter>
          ))}
          {check.countError ? <SectionFooter danger>{check.countError}</SectionFooter> : null}
          {check.checksumError ? <SectionFooter danger>{check.checksumError}</SectionFooter> : null}
        </View>
      ) : null}
      {check?.ok ? (
        <>
          <SectionFooter>{`Valid: ${check.words.length} words, checksum correct.`}</SectionFooter>
          <PhraseResult words={check.words} entropy={check.entropy} />
          <SeedSection words={check.words} />
        </>
      ) : null}
    </>
  );
}

/**
 * Phrases, entropy and passphrases live only in this screen's state: they are not saved, logged
 * or sent. Each mode keeps its own state while the screen is open.
 */
export function Bip39GeneratorScreen() {
  const colors = useTheme();
  const [mode, setMode] = useState<Mode>('generate');

  return (
    <Screen>
      <View style={styles.notice}>
        <SymbolView name="exclamationmark.triangle" size={20} tintColor={colors.danger} />
        <Text style={[styles.noticeText, { color: colors.text }]}>
          {WARNING} {PRIVACY}
        </Text>
      </View>
      <View style={styles.modes}>
        <SegmentedControl label="Mode" options={MODES} value={mode} onChange={setMode} />
      </View>
      <View style={[styles.mode, mode !== 'generate' && styles.hidden]}>
        <GenerateMode />
      </View>
      <View style={[styles.mode, mode !== 'entropy' && styles.hidden]}>
        <EntropyMode />
      </View>
      <View style={[styles.mode, mode !== 'phrase' && styles.hidden]}>
        <PhraseMode />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginHorizontal: 12,
  },
  noticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  modes: {
    alignItems: 'stretch',
  },
  mode: {
    gap: 24,
  },
  hidden: {
    display: 'none',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  cell: {
    flexDirection: 'row',
    alignItems: 'baseline',
    width: '33.33%',
    paddingHorizontal: 4,
    paddingVertical: 5,
    gap: 6,
  },
  number: {
    minWidth: 20,
    textAlign: 'right',
    fontFamily: monoFont,
    fontSize: 12,
  },
  word: {
    flexShrink: 1,
    fontFamily: monoFont,
    fontSize: 15,
  },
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
  problems: {
    gap: 6,
  },
});
