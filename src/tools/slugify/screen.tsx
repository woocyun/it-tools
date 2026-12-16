import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { slugify, type Separator } from './slugify';

const SEPARATORS = [
  { value: '-', label: 'a-b' },
  { value: '_', label: 'a_b' },
  { value: '.', label: 'a.b' },
] as const;

const ASCII_FOOTER =
  'Accents are removed, and letters such as ß, æ and ø are spelled out as ss, ae and o. Letters from other ' +
  'scripts, such as Cyrillic, Greek or Chinese, are dropped, and so are emoji.';
const UNICODE_FOOTER =
  'Accents are removed from Latin letters, and letters such as ß, æ and ø are spelled out as ss, ae and o. ' +
  'Letters from other scripts, such as Cyrillic, Greek or Chinese, are kept as they are; browsers show them, and ' +
  'percent-encode them when sending the URL. Emoji are dropped.';

/** The length limit typed, null for none, or undefined when it is not a whole number. */
function parseLimit(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!/^\d{1,4}$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

export function SlugifyScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [input, setInput] = useState('');
  const [separator, setSeparator] = useState<Separator>('-');
  const [lowercase, setLowercase] = useState(true);
  const [asciiOnly, setAsciiOnly] = useState(true);
  const [limitText, setLimitText] = useState('');
  const { copiedKey, copy } = useCopy();

  const limit = parseLimit(limitText);
  const text = useDeferredValue(input);
  const result = useMemo(
    () =>
      text.trim() === ''
        ? null
        : slugify(text, { separator, lowercase, asciiOnly, maxLength: limit === undefined ? null : limit }),
    [text, separator, lowercase, asciiOnly, limit],
  );

  const notes: string[] = [];
  if (result?.dropped) notes.push('Letters from other scripts were dropped. Turn off ASCII only to keep them.');
  if (result?.cutWord) notes.push('The first word is longer than the limit, so it was cut.');
  else if (result?.shortened) notes.push('Words that did not fit in the maximum length were left out.');

  return (
    <Screen>
      <Section title="Text">
        <TextInput
          accessibilityLabel="Text to turn into a slug"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste a title"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result && result.slug !== '' ? (
        <Section title="Slug" footer={notes.length > 0 ? notes.join(' ') : undefined}>
          <ValueRow value={result.slug} copied={copiedKey === 'slug'} onCopy={() => copy('slug', result.slug)} />
        </Section>
      ) : result ? (
        <SectionFooter>
          {result.shortened
            ? 'The slug is empty: a maximum length of 0 leaves no room for it.'
            : result.dropped
            ? 'The slug is empty: the text has no letters or digits from A to Z and 0 to 9. Turn off ASCII only to keep letters from other scripts.'
            : 'The slug is empty: the text has no letters or digits. Emoji and symbols are dropped.'}
        </SectionFooter>
      ) : null}

      <Section title="Options" footer={asciiOnly ? ASCII_FOOTER : UNICODE_FOOTER}>
        <OptionRow label="Separator">
          <SegmentedControl label="Separator" options={SEPARATORS} value={separator} onChange={setSeparator} />
        </OptionRow>
        <SwitchRow label="Lowercase" value={lowercase} onChange={setLowercase} />
        <SwitchRow label="ASCII only" value={asciiOnly} onChange={setAsciiOnly} />
        <OptionRow label="Maximum length">
          <TextInput
            accessibilityLabel="Maximum length"
            value={limitText}
            onChangeText={setLimitText}
            placeholder="None"
            placeholderTextColor={colors.textSecondary}
            keyboardType="number-pad"
            autoCorrect={false}
            spellCheck={false}
            clearButtonMode="while-editing"
            returnKeyType="done"
            style={[styles.limit, largeText && stackedField, { color: colors.text }]}
          />
        </OptionRow>
      </Section>
      {limit === undefined ? <SectionFooter danger>The maximum length must be a whole number.</SectionFooter> : null}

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
  limit: {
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
