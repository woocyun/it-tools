import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';

import { convertList, type Format, type LetterCase, type Sort, type Split } from './list-converter';

const SPLITS = [
  { value: 'line', label: 'New line' },
  { value: 'comma', label: 'Comma' },
  { value: 'semicolon', label: 'Semicolon' },
  { value: 'tab', label: 'Tab' },
  { value: 'whitespace', label: 'Whitespace' },
  { value: 'custom', label: 'Custom' },
] as const;

const SORTS = [
  { value: 'none', label: 'As given' },
  { value: 'az', label: 'A to Z' },
  { value: 'za', label: 'Z to A' },
  { value: 'natural', label: 'Natural' },
  { value: 'length', label: 'Length' },
] as const;

const CASES = [
  { value: 'keep', label: 'Keep' },
  { value: 'lower', label: 'lower' },
  { value: 'upper', label: 'UPPER' },
] as const;

const FORMATS = [
  { value: 'custom', label: 'Custom' },
  { value: 'json', label: 'JSON array' },
  { value: 'sql', label: 'SQL IN list' },
  { value: 'markdown', label: 'Markdown list' },
  { value: 'csv', label: 'CSV row' },
] as const;

/** Separators as typed in the custom field, so that picking `Custom` starts from the one in use. */
const SEPARATORS = [
  { value: ', ', label: 'Comma and space' },
  { value: ',', label: 'Comma' },
  { value: '\\n', label: 'New line' },
  { value: '\\t', label: 'Tab' },
  { value: '|', label: 'Pipe' },
  { value: 'custom', label: 'Custom' },
] as const;

type SeparatorChoice = (typeof SEPARATORS)[number]['value'];

const FORMAT_NOTES: Readonly<Record<Exclude<Format, 'custom'>, string>> = {
  json: 'Strings in double quotes, escaped as JSON requires.',
  sql: "Strings in single quotes, with any ' inside written twice. Paste after IN.",
  markdown: 'One "- " bullet per item. Line breaks inside an item become spaces.',
  csv: 'One record, quoted as RFC 4180 does when an item holds a comma, quote or line break.',
};

const ESCAPES = 'Type \\n for a line break and \\t for a tab.';

export function ListConverterScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [split, setSplit] = useState<Split>('line');
  const [customSplit, setCustomSplit] = useState('');
  const [trim, setTrim] = useState(true);
  const [removeEmpty, setRemoveEmpty] = useState(true);
  const [removeDuplicates, setRemoveDuplicates] = useState(false);
  const [letterCase, setLetterCase] = useState<LetterCase>('keep');
  const [sort, setSort] = useState<Sort>('none');
  const [reverse, setReverse] = useState(false);
  const [format, setFormat] = useState<Format>('custom');
  const [separatorChoice, setSeparatorChoice] = useState<SeparatorChoice>(', ');
  const [customSeparator, setCustomSeparator] = useState('');
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [open, setOpen] = useState('');
  const [close, setClose] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long list does not wait for each keystroke to be converted.
  const text = useDeferredValue(input);
  const separator = separatorChoice === 'custom' ? customSeparator : separatorChoice;

  const result = useMemo(() => {
    const converted = convertList(
      text,
      { split, customSplit, trim, removeEmpty, removeDuplicates, sort, reverse, letterCase },
      { format, separator, prefix, suffix, open, close },
    );
    return { ...converted, shown: preview(converted.output) };
  }, [text, split, customSplit, trim, removeEmpty, removeDuplicates, sort, reverse, letterCase, format, separator, prefix, suffix, open, close]);

  function pickSeparator(choice: SeparatorChoice) {
    if (choice === 'custom' && separatorChoice !== 'custom') setCustomSeparator(separatorChoice);
    setSeparatorChoice(choice);
  }

  const field: TextInputProps = { placeholderTextColor: colors.textSecondary, ...literalTextInput, style: [styles.field, { color: colors.text }] };

  return (
    <Screen>
      <Section title="List" footer={countText(result.before, result.items.length)}>
        <TextInput
          accessibilityLabel="List to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste items"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section footer={format === 'custom' ? undefined : FORMAT_NOTES[format]}>
        <OptionRow label="Output">
          <MenuButton label="Output" options={FORMATS} value={format} onChange={setFormat} />
        </OptionRow>
      </Section>

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy result'}
          disabled={result.items.length === 0}
          onPress={() => copy('output', result.output)}
        />
      </View>

      {result.items.length > 0 ? (
        <Section
          title="Result"
          footer={result.shown === result.output ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={result.shown} copied={copiedKey === 'output'} onCopy={() => copy('output', result.output)} />
        </Section>
      ) : null}

      {format === 'custom' ? (
        <Section title="Custom output" footer={`Prefix and suffix go around each item, Open and Close around the whole list. ${separatorChoice === 'custom' ? ESCAPES : ''}`.trim()}>
          <OptionRow label="Separator">
            <MenuButton label="Separator" options={SEPARATORS} value={separatorChoice} onChange={pickSeparator} />
          </OptionRow>
          {separatorChoice === 'custom' ? (
            <FieldRow label="Custom separator" value={customSeparator} onChange={setCustomSeparator} field={field} />
          ) : null}
          <FieldRow label="Prefix" value={prefix} onChange={setPrefix} field={field} />
          <FieldRow label="Suffix" value={suffix} onChange={setSuffix} field={field} />
          <FieldRow label="Open" value={open} onChange={setOpen} field={field} />
          <FieldRow label="Close" value={close} onChange={setClose} field={field} />
        </Section>
      ) : null}

      <Section title="Split" footer={split === 'custom' ? ESCAPES : undefined}>
        <OptionRow label="Split on">
          <MenuButton label="Split on" options={SPLITS} value={split} onChange={setSplit} />
        </OptionRow>
        {split === 'custom' ? (
          <FieldRow label="Separator" value={customSplit} onChange={setCustomSplit} field={field} />
        ) : null}
      </Section>

      <Section title="Clean up" footer="Applied in this order, before sorting.">
        <SwitchRow label="Trim each item" value={trim} onChange={setTrim} />
        <OptionRow label="Case">
          <SegmentedControl label="Case" options={CASES} value={letterCase} onChange={setLetterCase} />
        </OptionRow>
        <SwitchRow label="Remove empty items" value={removeEmpty} onChange={setRemoveEmpty} />
        <SwitchRow label="Remove duplicates" value={removeDuplicates} onChange={setRemoveDuplicates} />
      </Section>

      <Section title="Order" footer="Natural order puts item2 before item10.">
        <OptionRow label="Sort">
          <MenuButton label="Sort" options={SORTS} value={sort} onChange={setSort} />
        </OptionRow>
        <SwitchRow label="Reverse" value={reverse} onChange={setReverse} />
      </Section>
    </Screen>
  );
}

type FieldRowProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  field: TextInputProps;
};

function FieldRow({ label, value, onChange, field }: FieldRowProps) {
  return (
    <OptionRow label={label}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder="None" {...field} />
    </OptionRow>
  );
}

function countText(before: number, after: number): string {
  if (before === 0) return 'One item per line, or pick another separator under Split.';
  const items = (n: number) => `${n.toLocaleString('en-US')} item${n === 1 ? '' : 's'}`;
  return before === after ? `${items(before)}.` : `${items(before)} in, ${items(after)} out.`;
}

const styles = StyleSheet.create({
  input: {
    minHeight: 104,
    maxHeight: 240,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  field: {
    flex: 1,
    minHeight: 44,
    marginLeft: 16,
    paddingHorizontal: 6,
    fontFamily: monoFont,
    fontSize: 15,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
