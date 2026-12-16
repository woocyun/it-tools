import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { type Decimal, formatDecimal, parseNumber, type ParseResult } from '@/decimal/decimal';
import { monoFont, useTheme } from '@/theme';

import { asPercentage, parsePercentage, percentageChange, percentageOf } from './percentage';

const EMPTY = { percentage: '', number: '', part: '', whole: '', from: '', to: '' };

type Field = keyof typeof EMPTY;

type Result = { label: string; value: string };

/** A result to show, a reason there is none, or null while a number is still missing. */
type Outcome = { result: Result } | { error: string } | null;

function outcome(
  first: ParseResult,
  second: ParseResult,
  calculate: (first: Decimal, second: Decimal) => Result | null,
  noAnswer = '',
): Outcome {
  if (!first.ok) return { error: first.error };
  if (!second.ok) return { error: second.error };
  if (!first.value || !second.value) return null;
  const result = calculate(first.value, second.value);
  return result ? { result } : { error: noAnswer };
}

function describeChange(change: Decimal): Result {
  const value = `${formatDecimal(change)}%`;
  if (change.digits > 0n) return { label: 'Increase', value: `+${value}` };
  if (change.digits < 0n) return { label: 'Decrease', value };
  return { label: 'No change', value };
}

export function PercentageCalculatorScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [input, setInput] = useState(EMPTY);
  const { copiedKey, copy } = useCopy();

  const from = parseNumber(input.from);

  function field(name: Field, label: string, accessibilityLabel: string) {
    return (
      <OptionRow label={label}>
        <TextInput
          accessibilityLabel={accessibilityLabel}
          value={input[name]}
          onChangeText={(text) => setInput((current) => ({ ...current, [name]: text }))}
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
    );
  }

  function resultRow(key: string, current: Outcome) {
    if (!current || !('result' in current)) return null;
    const { label, value } = current.result;
    return <ValueRow label={label} value={value} copied={copiedKey === key} onCopy={() => copy(key, value)} />;
  }

  function footer(current: Outcome, hint?: string) {
    return current && 'error' in current ? <SectionFooter danger>{current.error}</SectionFooter> : hint;
  }

  const ofNumber = outcome(parsePercentage(input.percentage), parseNumber(input.number), (percentage, number) => ({
    label: 'Result',
    value: formatDecimal(percentageOf(percentage, number)),
  }));

  const ofWhole = outcome(
    parseNumber(input.part),
    parseNumber(input.whole),
    (part, whole) => {
      const percentage = asPercentage(part, whole);
      return percentage && { label: 'Result', value: `${formatDecimal(percentage)}%` };
    },
    'Nothing can be expressed as a percentage of 0.',
  );

  const change = outcome(
    from,
    parseNumber(input.to),
    (start, end) => {
      const percentage = percentageChange(start, end);
      return percentage && describeChange(percentage);
    },
    'A change from 0 cannot be expressed as a percentage.',
  );
  const fromNegative = from.ok && from.value !== null && from.value.digits < 0n;

  return (
    <Screen>
      <Section
        title="Percentage of a number"
        footer={footer(ofNumber, 'A comma is read as a decimal point, so leave out thousands separators.')}>
        {field('percentage', 'Percentage', 'Percentage to take')}
        {field('number', 'Of', 'Number to take the percentage of')}
        {resultRow('ofNumber', ofNumber)}
      </Section>

      <Section title="Number as a percentage" footer={footer(ofWhole)}>
        {field('part', 'Number', 'Number to express as a percentage')}
        {field('whole', 'Out of', 'Number that is 100%')}
        {resultRow('ofWhole', ofWhole)}
      </Section>

      <Section
        title="Percentage change"
        footer={footer(
          change,
          fromNegative ? 'A change from a negative number is measured against its size, without the sign.' : undefined,
        )}>
        {field('from', 'From', 'Number before the change')}
        {field('to', 'To', 'Number after the change')}
        {resultRow('change', change)}
      </Section>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title="Clear"
          disabled={Object.values(input).every((text) => text === '')}
          onPress={() => setInput(EMPTY)}
        />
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
