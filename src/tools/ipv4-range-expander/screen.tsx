import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { expandRange, type ExpandedRange } from './range';

/** Addresses go on the numbers and punctuation keyboard; the other literal settings still apply. */
const addressInput = {
  ...literalTextInput,
  keyboardType: 'numbers-and-punctuation',
  autoComplete: 'off',
} as const;

function count(value: number): string {
  return value.toLocaleString('en-US');
}

function plural(value: number, word: string): string {
  return `${count(value)} ${word}${value === 1 ? '' : 'es'}`;
}

function copyAllTitle(blocks: number): string {
  return blocks === 1 ? 'Copy block' : `Copy all ${blocks} blocks`;
}

function rangeNote(range: ExpandedRange): string {
  if (range.oneAddress) return 'One address, so one /32 block. Add an end address for a range.';
  const notes = [`From ${range.start} to ${range.end}.`];
  if (range.fromOneField) notes.push('Read from the range in the start field.');
  if (range.swapped) notes.push('The addresses were swapped to put them in order.');
  return notes.join(' ');
}

export function Ipv4RangeExpanderScreen() {
  const colors = useTheme();
  const [start, setStart] = useState('192.0.2.10');
  const [end, setEnd] = useState('192.0.2.20');
  const { copiedKey, copy } = useCopy();
  const result = expandRange(start, end);
  const range = result.status === 'ok' ? result.range : null;
  const inputStyle = [styles.input, { color: colors.text }];

  return (
    <Screen>
      <Section
        title="Range"
        footer={
          result.status === 'ok' ? (
            <SectionFooter>{rangeNote(result.range)}</SectionFooter>
          ) : (
            <SectionFooter danger={result.status === 'error'}>
              {result.status === 'empty'
                ? 'Enter a start and an end address, in either order, or a range such as 192.0.2.10-192.0.2.20 in the start field.'
                : result.message}
            </SectionFooter>
          )
        }>
        <TextInput
          accessibilityLabel="Start address"
          value={start}
          onChangeText={setStart}
          placeholder="Start, such as 192.0.2.10"
          placeholderTextColor={colors.textSecondary}
          {...addressInput}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={inputStyle}
        />
        <TextInput
          accessibilityLabel="End address"
          value={end}
          onChangeText={setEnd}
          placeholder="End, such as 192.0.2.20"
          placeholderTextColor={colors.textSecondary}
          {...addressInput}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={inputStyle}
        />
      </Section>

      {range ? (
        <>
          <Section
            title="Summary"
            footer={
              range.covering.extra === 0
                ? 'The range is exactly one CIDR block.'
                : `The smallest single block holding the range adds ${plural(range.covering.extra, 'address')} outside it.`
            }>
            <ValueRow
              label="Addresses"
              value={count(range.addresses)}
              copied={copiedKey === 'addresses'}
              onCopy={() => copy('addresses', String(range.addresses))}
            />
            <ValueRow
              label="CIDR blocks"
              value={count(range.blocks.length)}
              copied={copiedKey === 'blocks'}
              onCopy={() => copy('blocks', String(range.blocks.length))}
            />
            <ValueRow
              label="Smallest single block"
              layout="stacked"
              value={range.covering.cidr}
              note={`${range.covering.first} to ${range.covering.last}, ${plural(range.covering.size, 'address')}`}
              copied={copiedKey === 'covering'}
              onCopy={() => copy('covering', range.covering.cidr)}
            />
          </Section>

          <View style={styles.actions}>
            <Button
              variant="secondary"
              title={copiedKey === 'all' ? 'Copied' : copyAllTitle(range.blocks.length)}
              onPress={() => copy('all', range.blocks.map((block) => block.cidr).join('\n'))}
            />
          </View>

          <Section title="CIDR blocks" footer="One per line when copied together.">
            {range.blocks.map((block, index) => (
              <ValueRow
                key={block.cidr}
                label={block.cidr}
                value={plural(block.size, 'address')}
                copied={copiedKey === `block-${index}`}
                onCopy={() => copy(`block-${index}`, block.cidr)}
              />
            ))}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 17,
  },
  actions: {
    flexDirection: 'row',
  },
});
