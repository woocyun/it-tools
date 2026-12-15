import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { useTheme } from '@/theme';

import { joinSpelled, readNato, spellText, type Separator } from './nato';

type Direction = 'spell' | 'read';

const DIRECTIONS = [
  { value: 'spell', label: 'Text to NATO' },
  { value: 'read', label: 'NATO to text' },
] as const;

const SEPARATORS = [
  { value: 'line', label: 'Lines' },
  { value: 'space', label: 'Spaces' },
  { value: 'dash', label: 'Dashes' },
] as const;

const SPELL_FOOTER =
  'Letters use the ICAO spelling alphabet. Spaces and punctuation are named in parentheses. Characters with no ' +
  'spelling, such as emoji or letters from other scripts, are shown in brackets as they are.';
const READ_FOOTER =
  'Reads letter words (Alpha, Juliet and Xray too), digits as words (Tree, Fower, Fife and Niner too), names in ' +
  'parentheses such as (space), and characters in brackets. Letters come out as capitals unless Lowercase comes ' +
  'before them.';

export function TextToNatoAlphabetScreen() {
  const colors = useTheme();
  const [direction, setDirection] = useState<Direction>('spell');
  const [input, setInput] = useState('');
  const [separator, setSeparator] = useState<Separator>('space');
  const [showCase, setShowCase] = useState(false);
  const [niner, setNiner] = useState(false);
  const [radioDigits, setRadioDigits] = useState(false);
  const { copiedKey, copy } = useCopy();

  const text = useDeferredValue(input);
  const result = useMemo(() => {
    if (text === '') return null;
    if (direction === 'read') {
      const read = readNato(text);
      const notes =
        read.unknown.length > 0
          ? [`Left out, not recognised: ${read.unknown.slice(0, 10).join(', ')}${read.unknown.length > 10 ? ', \u2026' : ''}`]
          : [];
      return { value: read.text, notes };
    }
    const spelled = spellText(text, { showCase, niner, radioDigits });
    const notes: string[] = [];
    if (spelled.some((item) => item.accented)) {
      notes.push('Accented letters are spelled by their base letter, followed by the letter as typed.');
    }
    if (spelled.some((item) => item.kind === 'other')) {
      notes.push('Characters in brackets have no spelling; invisible ones are shown as their code point.');
    }
    return { value: joinSpelled(spelled, separator), notes };
  }, [text, direction, separator, showCase, niner, radioDigits]);

  // Switching direction carries the result over, so it can be checked by converting it back.
  function changeDirection(next: Direction) {
    if (next === direction) return;
    setDirection(next);
    if (result && result.value !== '') setInput(result.value);
  }

  return (
    <Screen>
      <Section title="Direction">
        <OptionRow label="Convert">
          <SegmentedControl label="Direction" options={DIRECTIONS} value={direction} onChange={changeDirection} />
        </OptionRow>
      </Section>

      <Section title={direction === 'spell' ? 'Text' : 'NATO words'}>
        <TextInput
          accessibilityLabel={direction === 'spell' ? 'Text to spell' : 'NATO words to read'}
          value={input}
          onChangeText={setInput}
          placeholder={direction === 'spell' ? 'Type or paste text' : 'Hotel India (space) Two'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result && result.value !== '' ? (
        <Section
          title={direction === 'spell' ? 'Spelled' : 'Text'}
          footer={result.notes.length > 0 ? result.notes.join(' ') : undefined}>
          <ValueRow value={result.value} copied={copiedKey === 'result'} onCopy={() => copy('result', result.value)} />
        </Section>
      ) : result ? (
        <SectionFooter>{['No NATO words found.', ...result.notes].join(' ')}</SectionFooter>
      ) : null}

      {direction === 'spell' ? (
        <Section title="Options" footer={SPELL_FOOTER}>
          <OptionRow label="Separate with">
            <SegmentedControl label="Separate with" options={SEPARATORS} value={separator} onChange={setSeparator} />
          </OptionRow>
          <SwitchRow label="Show uppercase and lowercase" value={showCase} onChange={setShowCase} />
          <SwitchRow label="Niner for 9" value={niner} onChange={setNiner} />
          <SwitchRow label="Tree, Fower, Fife for 3, 4, 5" value={radioDigits} onChange={setRadioDigits} />
        </Section>
      ) : (
        <Section title="How it reads" footer={READ_FOOTER}>
          <ValueRow
            label="Example"
            layout="stacked"
            value="Uppercase Hotel Lowercase India (space) Two"
            note="Gives Hi 2"
            copied={copiedKey === 'example'}
            onCopy={() => copy('example', 'Uppercase Hotel Lowercase India (space) Two')}
          />
        </Section>
      )}

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 104,
    maxHeight: 240,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
  },
});
