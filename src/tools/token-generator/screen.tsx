import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { Slider } from '@/components/slider';
import { Stepper } from '@/components/stepper';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceRandomBytes } from '@/crypto/device';

import { buildAlphabet, CHARACTER_SETS, entropyBits, generateToken, type CharacterSetChoice } from './token';

const MAX_LENGTH = 256;
const DEFAULT_LENGTH = 32;
const DEFAULT_CHOICE: CharacterSetChoice = { uppercase: true, lowercase: true, digits: true, symbols: false };

/** A new token, or `null` when no character set is on. */
function generate(choice: CharacterSetChoice, length: number): string | null {
  const alphabet = buildAlphabet(choice);
  return alphabet === '' ? null : generateToken(alphabet, length, deviceRandomBytes);
}

function describe(alphabetSize: number, length: number): string {
  const characters = length === 1 ? '1 character' : `${length} characters`;
  return `${characters}, each picked at random from ${alphabetSize}. About ${entropyBits(alphabetSize, length)} bits of entropy.`;
}

export function TokenGeneratorScreen() {
  const [choice, setChoice] = useState(DEFAULT_CHOICE);
  const [length, setLength] = useState(DEFAULT_LENGTH);
  const [token, setToken] = useState(() => generate(DEFAULT_CHOICE, DEFAULT_LENGTH));
  const { copiedKey, copy } = useCopy();

  function update(nextChoice: CharacterSetChoice, nextLength: number) {
    setChoice(nextChoice);
    setLength(nextLength);
    setToken(generate(nextChoice, nextLength));
  }

  return (
    <Screen>
      <Section title="Options">
        <View>
          <OptionRow label="Length">
            <Stepper
              label="Length"
              value={length}
              min={1}
              max={MAX_LENGTH}
              onChange={(next) => update(choice, next)}
            />
          </OptionRow>
          <Slider
            label="Length"
            value={length}
            min={1}
            max={MAX_LENGTH}
            onChange={(next) => next !== length && update(choice, next)}
          />
        </View>
        {CHARACTER_SETS.map((set) => (
          <SwitchRow
            key={set.id}
            label={set.name}
            value={choice[set.id]}
            onChange={(on) => update({ ...choice, [set.id]: on }, length)}
          />
        ))}
      </Section>

      {token === null ? (
        <SectionFooter danger>Turn on at least one kind of character.</SectionFooter>
      ) : (
        <Section title="Token" footer={describe(buildAlphabet(choice).length, length)}>
          <ValueRow value={token} copied={copiedKey === 'token'} onCopy={() => copy('token', token)} />
        </Section>
      )}

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title={copiedKey === 'token' ? 'Copied' : 'Copy'}
          disabled={token === null}
          onPress={() => token !== null && copy('token', token)}
        />
        <Button title="Generate" disabled={token === null} onPress={() => update(choice, length)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
