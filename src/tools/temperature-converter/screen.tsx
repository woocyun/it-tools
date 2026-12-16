import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { MenuButton } from '@/components/menu-button';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { type Decimal, formatDecimal, parseNumber } from '@/decimal/decimal';
import { monoFont, useTheme } from '@/theme';

import { convert, getScale, isBelowAbsoluteZero, type Scale, type ScaleId, scales } from './temperature';

const SCALE_OPTIONS = scales.map((scale) => ({ value: scale.id, label: scaleLabel(scale) }));

/** The scales in use today. The others are listed apart, as historical. */
const CURRENT_SCALES: readonly ScaleId[] = ['celsius', 'fahrenheit', 'kelvin', 'rankine'];

function scaleLabel({ name, symbol }: Scale): string {
  return `${name} (${symbol})`;
}

export function TemperatureConverterScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [input, setInput] = useState('');
  const [scaleId, setScaleId] = useState<ScaleId>('celsius');
  const { copiedKey, copy } = useCopy();

  const from = getScale(scaleId);
  const parsed = parseNumber(input);
  const value = parsed.ok ? parsed.value : null;

  let error: string | null = null;
  if (!parsed.ok) {
    error = parsed.error;
  } else if (value && isBelowAbsoluteZero(value, from)) {
    error = `Nothing can be colder than absolute zero, which is ${formatDecimal(from.absoluteZero)} ${from.symbol}.`;
  }

  const others = scales.filter((scale) => scale.id !== scaleId);

  function resultRow(temperature: Decimal, to: Scale) {
    const result = formatDecimal(convert(temperature, from, to));
    return (
      <ValueRow
        key={to.id}
        label={scaleLabel(to)}
        value={result}
        copied={copiedKey === to.id}
        onCopy={() => copy(to.id, result)}
      />
    );
  }

  return (
    <Screen>
      <Section
        title="Temperature"
        footer={
          error ? (
            <SectionFooter danger>{error}</SectionFooter>
          ) : (
            'A comma is read as a decimal point, so leave out thousands separators.'
          )
        }>
        <OptionRow label="Scale">
          <MenuButton label="Scale" options={SCALE_OPTIONS} value={scaleId} onChange={setScaleId} />
        </OptionRow>
        <OptionRow label="Value">
          <TextInput
            accessibilityLabel={`Temperature in ${from.name}`}
            value={input}
            onChangeText={setInput}
            placeholder="Enter a number"
            placeholderTextColor={colors.textSecondary}
            // The decimal pad has no minus key.
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            clearButtonMode="while-editing"
            returnKeyType="done"
            style={[styles.input, largeText && stackedField, { color: colors.text }]}
          />
        </OptionRow>
      </Section>

      {value && !error ? (
        <>
          <Section title="Result">
            {others.filter((scale) => CURRENT_SCALES.includes(scale.id)).map((scale) => resultRow(value, scale))}
          </Section>

          <Section title="Historical scales" footer="The Delisle scale runs backwards: a higher number is colder.">
            {others.filter((scale) => !CURRENT_SCALES.includes(scale.id)).map((scale) => resultRow(value, scale))}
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
    flex: 1,
    minHeight: 44,
    paddingLeft: 14,
    paddingRight: 6,
    fontFamily: monoFont,
    fontSize: 17,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
  },
});
