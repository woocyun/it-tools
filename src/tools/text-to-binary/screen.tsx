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
import { monoFont, useTheme } from '@/theme';

import { binaryToText, textToBinary, type Layout } from './binary';

type Direction = 'encode' | 'decode';

const DIRECTIONS = [
  { value: 'encode', label: 'Text to binary' },
  { value: 'decode', label: 'Binary to text' },
] as const;

const LAYOUTS = [
  { value: 'spaces', label: 'Spaces' },
  { value: 'none', label: 'None' },
  { value: 'characters', label: 'Per character' },
] as const;

const ENCODE_FOOTER =
  'Text is encoded as UTF-8: letters, digits and punctuation from ASCII take 1 byte each, and other characters, ' +
  'such as \u00e9, \u20ac or emoji, take 2 to 4 bytes.';
const DECODE_FOOTER =
  'Eight bits to a byte, with spaces or line breaks between them, or none. The bytes are read as UTF-8.';
const LAYOUT_FOOTER =
  'Per character puts each character on its own line, so the bytes of one character stay together. An emoji ' +
  'may be several characters, such as a hand and its skin tone.';

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function TextToBinaryScreen() {
  const colors = useTheme();
  const [direction, setDirection] = useState<Direction>('encode');
  const [input, setInput] = useState('');
  const [layout, setLayout] = useState<Layout>('spaces');
  const [showOther, setShowOther] = useState(false);
  const { copiedKey, copy } = useCopy();

  const text = useDeferredValue(input);
  const encoded = useMemo(
    () => (direction === 'encode' && text !== '' ? textToBinary(text, layout) : null),
    [direction, text, layout],
  );
  const decoded = useMemo(
    () => (direction === 'decode' && text.trim() !== '' ? binaryToText(text) : null),
    [direction, text],
  );

  // Switching direction carries the result over, so it can be checked by converting it back.
  function changeDirection(next: Direction) {
    if (next === direction) return;
    setDirection(next);
    if (encoded) setInput(encoded.binary);
    else if (decoded && decoded.ok) setInput(decoded.text);
  }

  return (
    <Screen>
      <Section title="Direction">
        <OptionRow label="Convert">
          <SegmentedControl label="Direction" options={DIRECTIONS} value={direction} onChange={changeDirection} />
        </OptionRow>
      </Section>

      <Section
        title={direction === 'encode' ? 'Text' : 'Binary'}
        footer={direction === 'encode' ? ENCODE_FOOTER : DECODE_FOOTER}>
        <TextInput
          accessibilityLabel={direction === 'encode' ? 'Text to convert to binary' : 'Binary to convert to text'}
          value={input}
          onChangeText={setInput}
          placeholder={direction === 'encode' ? 'Type or paste text' : '01001000 01101001'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, direction === 'decode' && styles.mono, { color: colors.text }]}
        />
      </Section>

      {encoded ? (
        <Section
          title="UTF-8 bytes"
          footer={`${plural(encoded.characters, 'character')}, ${plural(encoded.bytes, 'byte')}.${
            encoded.multiByte ? ' Characters outside ASCII take 2 to 4 bytes each.' : ''
          }`}>
          <ValueRow
            label={showOther ? 'Binary' : undefined}
            layout="stacked"
            value={encoded.binary}
            copied={copiedKey === 'binary'}
            onCopy={() => copy('binary', encoded.binary)}
          />
          {showOther ? (
            <>
              <ValueRow
                label="Hexadecimal"
                layout="stacked"
                value={encoded.hex}
                copied={copiedKey === 'hex'}
                onCopy={() => copy('hex', encoded.hex)}
              />
              <ValueRow
                label="Octal"
                layout="stacked"
                value={encoded.octal}
                copied={copiedKey === 'octal'}
                onCopy={() => copy('octal', encoded.octal)}
              />
            </>
          ) : null}
        </Section>
      ) : null}

      {decoded && !decoded.ok ? <SectionFooter danger>{decoded.error}</SectionFooter> : null}
      {decoded && decoded.ok ? (
        <Section
          title="Text"
          footer={`${plural(decoded.bytes, 'byte')}, ${plural(Array.from(decoded.text).length, 'character')}.`}>
          <ValueRow value={decoded.text} copied={copiedKey === 'text'} onCopy={() => copy('text', decoded.text)} />
        </Section>
      ) : null}

      {direction === 'encode' ? (
        <Section title="Options" footer={LAYOUT_FOOTER}>
          <OptionRow label="Separate bytes">
            <SegmentedControl label="Separate bytes" options={LAYOUTS} value={layout} onChange={setLayout} />
          </OptionRow>
          <SwitchRow label="Show hexadecimal and octal" value={showOther} onChange={setShowOther} />
        </Section>
      ) : null}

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
  mono: {
    fontFamily: monoFont,
    fontSize: 15,
  },
  actions: {
    flexDirection: 'row',
  },
});
