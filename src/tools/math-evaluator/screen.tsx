import { useMemo, useState } from 'react';
import { InputAccessoryView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { type AngleUnit, evaluateLines } from '@/math/evaluate';
import { formatValue } from '@/math/value';
import { monoFont, useTheme } from '@/theme';

import { addToHistory, describeResult, type HistoryEntry, insertAt } from './math-evaluator';

const ANGLE_UNITS: readonly { value: AngleUnit; label: string }[] = [
  { value: 'radians', label: 'Radians' },
  { value: 'degrees', label: 'Degrees' },
];

/** Keys above the keyboard for what the number and punctuation keyboard keeps on its second page. */
const KEYS = ['+', '-', '*', '/', '^', '(', ')', '%', '!', '=', ','] as const;

/**
 * Each visit to the tool links its field to the keys above the keyboard with a new ID. React Native reuses the
 * native views of an earlier visit, and a reused field that is given the same ID again never takes it up, so on
 * every visit after the first the keys did not appear.
 */
let accessoryCount = 0;

const SYNTAX_NOTE =
  'Numbers like 1.5, 2e-3 or 1_000. Operators + - * / and % (remainder), ^ or ** for powers, ! for factorial. ' +
  '^ goes right to left and binds tighter than a leading minus: -2^2 is -4, 2^3^2 is 512. ' +
  'Constants pi, e, tau. Functions sqrt, cbrt, abs, round(x, places), floor, ceil, min, max, exp, ln, log (base 10), ' +
  'log2, sin, cos, tan, asin, acos, atan. Give a name a value with x = 3 and use it on the lines after.';

const PRECISION_NOTE =
  'Decimals stay exact through + - * / %, whole powers and rounding, so 0.1 + 0.2 is 0.3. Other results are ' +
  'floating point, shown to 15 significant digits; copying takes the full value.';

export function MathEvaluatorScreen() {
  const colors = useTheme();
  const [accessoryId] = useState(() => `math-evaluator-keys-${++accessoryCount}`);
  const [input, setInput] = useState('');
  const [angle, setAngle] = useState<AngleUnit>('radians');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  // Set only right after a key above the keyboard inserts text, to move the cursor past it.
  const [cursor, setCursor] = useState<{ start: number; end: number } | undefined>(undefined);
  const { copiedKey, copy } = useCopy();

  const result = useMemo(() => evaluateLines(input, { angle }), [input, angle]);
  const multiline = input.trim().includes('\n');
  const status = describeResult(result, multiline);
  const variables = (result.kind === 'value' && multiline ? result.variables : [])
    .filter(([name]) => status.kind !== 'value' || name !== status.label)
    .map(([name, value]) => ({ name, ...formatValue(value) }));
  const rounded =
    (status.kind === 'value' && status.rounded) || variables.some((variable) => variable.shown !== variable.full);

  function insert(text: string) {
    const next = insertAt(input, selection, text);
    setInput(next.value);
    const at = { start: next.cursor, end: next.cursor };
    setSelection(at);
    setCursor(at);
  }

  function keep() {
    if (status.kind !== 'value') return;
    setHistory((current) => addToHistory(current, { expression: input.trim(), result: status.shown }));
  }

  const kept = status.kind === 'value' && history[0]?.expression === input.trim();

  return (
    <Screen>
      <View style={styles.section}>
        <Section title="Expression">
          <TextInput
            accessibilityLabel="Expression"
            value={input}
            onChangeText={setInput}
            selection={cursor}
            onSelectionChange={(event) => {
              setSelection(event.nativeEvent.selection);
              setCursor(undefined);
            }}
            placeholder="Such as 2 * (3 + 4)^2 / 7"
            placeholderTextColor={colors.textSecondary}
            multiline
            {...literalTextInput}
            keyboardType="numbers-and-punctuation"
            inputAccessoryViewID={accessoryId}
            style={[styles.input, { color: colors.text }]}
          />
        </Section>
        {status.kind === 'error' ? (
          <SectionFooter danger>{status.message}</SectionFooter>
        ) : status.kind === 'incomplete' ? (
          <SectionFooter>{status.message}</SectionFooter>
        ) : null}
      </View>

      <Section>
        <OptionRow label="Angles">
          <SegmentedControl label="Angle unit" options={ANGLE_UNITS} value={angle} onChange={setAngle} />
        </OptionRow>
      </Section>

      {status.kind === 'value' ? (
        <Section
          title="Result"
          footer={rounded ? 'Rounded for display. Copying takes the full value.' : undefined}>
          <ValueRow
            label={status.label}
            value={status.shown}
            layout={status.shown.length > 18 ? 'stacked' : 'inline'}
            copied={copiedKey === 'result'}
            onCopy={() => copy('result', status.full)}
          />
          {variables.map(({ name, shown, full }) => (
            <ValueRow
              key={name}
              label={name}
              value={shown}
              copied={copiedKey === `variable.${name}`}
              onCopy={() => copy(`variable.${name}`, full)}
            />
          ))}
        </Section>
      ) : null}

      <ButtonRow>
        <Button title={kept ? 'In history' : 'Add to history'} disabled={status.kind !== 'value' || kept} onPress={keep} />
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </ButtonRow>

      {history.length > 0 ? (
        <Section title="History" footer="Tap a line to edit it again. History is cleared when you leave this tool.">
          {history.map((entry) => (
            <Pressable
              key={entry.expression}
              accessibilityRole="button"
              accessibilityLabel={`${entry.expression}, equals ${entry.result}`}
              accessibilityHint="Puts the expression back in the field"
              onPress={() => setInput(entry.expression)}
              style={({ pressed }) => [styles.historyRow, pressed && { backgroundColor: colors.separator }]}>
              <Text numberOfLines={3} style={[styles.historyExpression, { color: colors.text }]}>
                {entry.expression}
              </Text>
              <Text numberOfLines={1} style={[styles.historyResult, { color: colors.textSecondary }]}>
                = {entry.result}
              </Text>
            </Pressable>
          ))}
        </Section>
      ) : null}

      <Section title="Syntax" footer={PRECISION_NOTE}>
        <Text style={[styles.note, { color: colors.text }]}>{SYNTAX_NOTE}</Text>
      </Section>

      {/*
        The keys are drawn above the keyboard, not here. React Native keeps a placeholder view here, hidden, with
        the same background color; when it reuses that native view for a later visit to this tool, it can show it
        as an empty bar over the top of the page. The style keeps the placeholder invisible and lets taps through.
      */}
      <InputAccessoryView nativeID={accessoryId} backgroundColor={colors.control} style={styles.placeholder}>
        <ScrollView horizontal keyboardShouldPersistTaps="always" contentContainerStyle={styles.keys}>
          {KEYS.map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`Type ${key}`}
              onPress={() => insert(key)}
              style={({ pressed }) => [
                styles.key,
                { backgroundColor: pressed ? colors.separator : colors.controlSelected },
              ]}>
              <Text style={[styles.keyLabel, { color: colors.text }]}>{key}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </InputAccessoryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  input: {
    minHeight: 88,
    maxHeight: 220,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 17,
    textAlignVertical: 'top',
  },
  historyRow: {
    gap: 2,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  historyExpression: {
    fontFamily: monoFont,
    fontSize: 15,
  },
  historyResult: {
    fontFamily: monoFont,
    fontSize: 13,
  },
  note: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13,
    lineHeight: 18,
  },
  placeholder: {
    opacity: 0,
    pointerEvents: 'none',
  },
  keys: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  key: {
    minWidth: 40,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyLabel: {
    fontFamily: monoFont,
    fontSize: 18,
    fontWeight: '600',
  },
});
