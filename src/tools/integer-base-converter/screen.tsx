import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { formatInteger, MAX_BASE, MIN_BASE, parseInteger } from './convert';

const DEFAULT_INPUT_BASE = 10;
const DEFAULT_OTHER_BASE = 36;

/** The bases most numbers are written in, one press away. */
const COMMON_BASES = [
  { value: '2', label: '2' },
  { value: '8', label: '8' },
  { value: '10', label: '10' },
  { value: '16', label: '16' },
] as const;

const RESULT_BASES = [
  { label: 'Binary', base: 2 },
  { label: 'Octal', base: 8 },
  { label: 'Decimal', base: 10 },
  { label: 'Hexadecimal', base: 16 },
] as const;

export function IntegerBaseConverterScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [inputBase, setInputBase] = useState(DEFAULT_INPUT_BASE);
  const [otherBase, setOtherBase] = useState(DEFAULT_OTHER_BASE);
  const { copiedKey, copy } = useCopy();

  const result = input.trim() === '' ? null : parseInteger(input, inputBase);
  const otherLabel = `Base ${otherBase}`;
  const otherValue = result?.ok ? formatInteger(result.value, otherBase) : '';

  return (
    <Screen>
      <Section title="Input base">
        <OptionRow label="Base">
          <Stepper label="Input base" value={inputBase} min={MIN_BASE} max={MAX_BASE} onChange={setInputBase} />
        </OptionRow>
        <OptionRow label="Common">
          <SegmentedControl
            label="Common input bases"
            options={COMMON_BASES}
            value={String(inputBase)}
            onChange={(value) => setInputBase(Number(value))}
          />
        </OptionRow>
      </Section>

      <Section
        title="Number"
        footer="A whole number of any size, with an optional minus sign. Letters can be in either case. Spaces and underscores are ignored, and so is a 0b, 0o or 0x prefix that matches the base.">
        <TextInput
          accessibilityLabel={`Number in base ${inputBase}`}
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste a number"
          placeholderTextColor={colors.textSecondary}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result && !result.ok ? (
        <SectionFooter danger>{result.error}</SectionFooter>
      ) : result ? (
        <>
          <Section
            title="Result"
            footer={
              result.value < 0n ? 'Negative numbers are written with a minus sign, not in two’s complement.' : undefined
            }>
            {RESULT_BASES.map(({ label, base }) => {
              const value = formatInteger(result.value, base);
              return (
                <ValueRow
                  key={label}
                  label={label}
                  layout="stacked"
                  value={value}
                  copied={copiedKey === label}
                  onCopy={() => copy(label, value)}
                />
              );
            })}
          </Section>

          <Section title="Other base" footer="Digits above 9 are written as the letters a to z.">
            <OptionRow label="Base">
              <Stepper label="Other base" value={otherBase} min={MIN_BASE} max={MAX_BASE} onChange={setOtherBase} />
            </OptionRow>
            <ValueRow
              label={otherLabel}
              layout="stacked"
              value={otherValue}
              copied={copiedKey === 'other'}
              onCopy={() => copy('other', otherValue)}
            />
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
    minHeight: 76,
    maxHeight: 240,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
