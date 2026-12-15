import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';

import { textStatistics } from '../text-statistics/statistics';
import { formatLorem, generateLorem, type LoremFormat, type LoremOptions, type LoremUnit } from './lorem';

const UNITS: readonly { value: LoremUnit; label: string }[] = [
  { value: 'paragraphs', label: 'Paragraphs' },
  { value: 'sentences', label: 'Sentences' },
  { value: 'words', label: 'Words' },
];

const FORMATS: readonly { value: LoremFormat; label: string }[] = [
  { value: 'text', label: 'Plain text' },
  { value: 'html', label: 'HTML' },
];

/** The count each unit starts at, and the most it allows. */
const LIMITS: Record<LoremUnit, { initial: number; max: number; name: string }> = {
  paragraphs: { initial: 3, max: 50, name: 'Paragraphs' },
  sentences: { initial: 5, max: 200, name: 'Sentences' },
  words: { initial: 50, max: 2000, name: 'Words' },
};

const DEFAULT_OPTIONS: LoremOptions = { unit: 'paragraphs', count: LIMITS.paragraphs.initial, startWithClassic: true };

function plural(count: number, noun: string): string {
  return `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;
}

export function LoremIpsumGeneratorScreen() {
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [format, setFormat] = useState<LoremFormat>('text');
  const [paragraphs, setParagraphs] = useState(() => generateLorem(DEFAULT_OPTIONS));
  const { copiedKey, copy } = useCopy();

  const output = formatLorem(paragraphs, format);
  const words = textStatistics(formatLorem(paragraphs, 'text')).words;
  const characters = textStatistics(output).characters;

  function update(next: LoremOptions) {
    setOptions(next);
    setParagraphs(generateLorem(next));
  }

  function changeUnit(unit: LoremUnit) {
    if (unit !== options.unit) update({ ...options, unit, count: LIMITS[unit].initial });
  }

  const limit = LIMITS[options.unit];

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Generate">
          <SegmentedControl label="Generate" options={UNITS} value={options.unit} onChange={changeUnit} />
        </OptionRow>
        <OptionRow label={limit.name}>
          <Stepper
            label={limit.name}
            value={options.count}
            min={1}
            max={limit.max}
            onChange={(count) => update({ ...options, count })}
          />
        </OptionRow>
        <SwitchRow
          label="Start with Lorem ipsum"
          value={options.startWithClassic}
          onChange={(startWithClassic) => update({ ...options, startWithClassic })}
        />
        <OptionRow label="Format">
          <SegmentedControl label="Format" options={FORMATS} value={format} onChange={setFormat} />
        </OptionRow>
      </Section>

      <Section title="Text" footer={`${plural(words, 'word')}, ${plural(characters, 'character')}`}>
        <ValueRow value={output} copied={copiedKey === 'output'} onCopy={() => copy('output', output)} />
      </Section>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title={copiedKey === 'output' ? 'Copied' : 'Copy'}
          onPress={() => copy('output', output)}
        />
        <Button title="Generate" onPress={() => update(options)} />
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
