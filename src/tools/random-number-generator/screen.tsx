import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { MenuButton } from '@/components/menu-button';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Section, SectionFooter } from '@/components/section';
import { Stepper } from '@/components/stepper';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceRandomBytes } from '@/crypto/device';
import { monoFont, useTheme } from '@/theme';

import {
  check,
  type Check,
  drawNumbers,
  formatNumber,
  type Input,
  MAX_COUNT,
  MAX_DECIMALS,
  joinNumbers,
  type Order,
  type Separator,
  sortNumbers,
  stepText,
} from './random-numbers';

const ORDERS = [
  { value: 'drawn', label: 'As drawn' },
  { value: 'ascending', label: 'Ascending' },
  { value: 'descending', label: 'Descending' },
] as const;

const SEPARATOR_OPTIONS = [
  { value: 'line', label: 'New line' },
  { value: 'comma', label: 'Comma' },
  { value: 'comma-space', label: 'Comma and space' },
  { value: 'space', label: 'Space' },
  { value: 'tab', label: 'Tab' },
] as const;

const INITIAL: Input = { minText: '1', maxText: '100', countText: '1', decimals: 0, repeats: true };

/** Numbers drawn, scaled by 10^decimals, with the decimal places they were drawn with. */
type Draw = { values: number[]; decimals: number };

const NOTHING: Draw = { values: [], decimals: 0 };

function generate(input: Input): Draw {
  const result = check(input);
  if (!result.ok) return NOTHING;
  return { values: drawNumbers(result.settings, deviceRandomBytes), decimals: result.settings.decimals };
}

function RangeFooter({ result, decimals }: { result: Check; decimals: number }) {
  if (!result.ok && result.part === 'range') return <SectionFooter danger>{result.error}</SectionFooter>;
  // The options are at fault, so the range itself is fine but its size is not known here: describe the limits only.
  if (!result.ok) return <SectionFooter>Whole numbers from -1,000,000 to 1,000,000, both ends included.</SectionFooter>;
  const size = result.size.toLocaleString('en-US');
  const steps = decimals === 0 ? '' : ` in steps of ${stepText(decimals)}`;
  return (
    <SectionFooter>
      Whole numbers from -1,000,000 to 1,000,000, both ends included. This range holds{' '}
      {result.size === 1 ? '1 number' : `${size} numbers`}
      {steps}.
    </SectionFooter>
  );
}

type ResultRowProps = {
  text: string;
  index: number;
  last: boolean;
  copied: boolean;
  onCopy: (index: number, text: string) => void;
};

const ResultRow = memo(function ResultRow({ text, index, last, copied, onCopy }: ResultRowProps) {
  const colors = useTheme();
  const first = index === 0;
  return (
    <View style={[styles.card, { backgroundColor: colors.card }, first && styles.cardFirst, last && styles.cardLast]}>
      {first ? null : <View style={[styles.separator, { backgroundColor: colors.separator }]} />}
      <ValueRow value={text} copied={copied} onCopy={() => onCopy(index, text)} />
    </View>
  );
});

export function RandomNumberGeneratorScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [input, setInput] = useState(INITIAL);
  const [drawn, setDrawn] = useState(() => generate(INITIAL));
  const [order, setOrder] = useState<Order>('drawn');
  const [separator, setSeparator] = useState<Separator>('line');
  const { copiedKey, copy } = useCopy();

  const result = check(input);
  // Sorting only reorders what was drawn: it never draws again.
  const texts = useMemo(
    () => sortNumbers(drawn.values, order).map((value) => formatNumber(value, drawn.decimals)),
    [drawn, order],
  );

  function change(next: Partial<Input>) {
    const updated = { ...input, ...next };
    setInput(updated);
    setDrawn(generate(updated));
  }

  // Kept the same from one render to the next, so the rows that did not change are not drawn again.
  const latestCopy = useRef(copy);
  useEffect(() => {
    latestCopy.current = copy;
  });
  const copyOne = useCallback((index: number, text: string) => latestCopy.current(`n${index}`, text), []);

  const numberField = {
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    placeholderTextColor: colors.textSecondary,
    clearButtonMode: 'while-editing',
    returnKeyType: 'done',
    style: [styles.number, largeText && stackedField, { color: colors.text }],
  } as const;

  const header = (
    <View style={styles.header}>
      <Section title="Range" footer={<RangeFooter result={result} decimals={input.decimals} />}>
        <OptionRow label="Minimum">
          <TextInput
            {...numberField}
            // The number pad has no minus key.
            keyboardType="numbers-and-punctuation"
            accessibilityLabel="Minimum"
            value={input.minText}
            onChangeText={(minText) => change({ minText })}
            placeholder="Whole number"
            maxLength={12}
          />
        </OptionRow>
        <OptionRow label="Maximum">
          <TextInput
            {...numberField}
            keyboardType="numbers-and-punctuation"
            accessibilityLabel="Maximum"
            value={input.maxText}
            onChangeText={(maxText) => change({ maxText })}
            placeholder="Whole number"
            maxLength={12}
          />
        </OptionRow>
      </Section>

      <Section
        title="Options"
        footer={
          !result.ok && result.part === 'options' ? (
            <SectionFooter danger>{result.error}</SectionFooter>
          ) : input.repeats ? (
            'Each number is drawn on its own, so the same number can come up more than once.'
          ) : (
            'No number comes up twice.'
          )
        }>
        <OptionRow label="How many">
          <TextInput
            {...numberField}
            keyboardType="number-pad"
            accessibilityLabel={`How many numbers, 1 to ${MAX_COUNT.toLocaleString('en-US')}`}
            value={input.countText}
            onChangeText={(countText) => change({ countText })}
            placeholder="1 to 1,000"
            maxLength={5}
          />
        </OptionRow>
        <OptionRow label="Decimal places">
          <Stepper
            label="Decimal places"
            value={input.decimals}
            min={0}
            max={MAX_DECIMALS}
            onChange={(decimals) => change({ decimals })}
          />
        </OptionRow>
        <SwitchRow label="Allow repeats" value={input.repeats} onChange={(repeats) => change({ repeats })} />
        <OptionRow label="Order">
          <MenuButton label="Order" options={ORDERS} value={order} onChange={setOrder} />
        </OptionRow>
        <OptionRow label="Copy all with">
          <MenuButton label="Copy all with" options={SEPARATOR_OPTIONS} value={separator} onChange={setSeparator} />
        </OptionRow>
      </Section>

      <ButtonRow>
        <Button
          variant="secondary"
          title={copiedKey === 'all' ? 'Copied' : texts.length > 1 ? 'Copy all' : 'Copy'}
          disabled={texts.length === 0}
          onPress={() => copy('all', joinNumbers(texts, separator))}
        />
        <Button title="Generate" disabled={!result.ok} onPress={() => setDrawn(generate(input))} />
      </ButtonRow>

      {texts.length > 0 ? (
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textSecondary }]}>
          {texts.length === 1 ? 'Number' : `${texts.length.toLocaleString('en-US')} numbers`}
        </Text>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { backgroundColor: colors.background }]}>
      <FlatList
        data={texts}
        keyExtractor={(_, index) => String(index)}
        extraData={copiedKey}
        renderItem={({ item, index }) => (
          <ResultRow
            text={item}
            index={index}
            last={index === texts.length - 1}
            copied={copiedKey === `n${index}`}
            onCopy={copyOne}
          />
        )}
        ListHeaderComponent={header}
        ListFooterComponent={
          texts.length > 0 ? (
            <View style={styles.footer}>
              <SectionFooter>
                From the device&apos;s secure random source, every number in the range equally likely. Tap a number to
                copy it.
              </SectionFooter>
            </View>
          ) : undefined
        }
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        initialNumToRender={20}
        maxToRenderPerBatch={20}
        windowSize={11}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  header: {
    gap: 22,
    marginBottom: 8,
  },
  number: {
    flex: 1,
    minHeight: 44,
    paddingLeft: 14,
    paddingRight: 6,
    fontFamily: monoFont,
    fontSize: 17,
    textAlign: 'right',
  },
  title: {
    marginLeft: 12,
    fontSize: 13,
    lineHeight: 18,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  card: {
    overflow: 'hidden',
  },
  cardFirst: {
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderCurve: 'continuous',
  },
  cardLast: {
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    borderCurve: 'continuous',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  footer: {
    marginTop: 8,
  },
});
