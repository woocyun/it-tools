import { SymbolView } from 'expo-symbols';
import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { escapeText, type EscapeStyle } from '@/text/unicode-escapes';
import { monoFont, useTheme } from '@/theme';

import { describeCharacters, STYLE_OPTIONS, unicodeToText, type CharacterInfo } from './unicode';

type Direction = 'encode' | 'decode';

const DIRECTIONS = [
  { value: 'encode', label: 'Text to Unicode' },
  { value: 'decode', label: 'Unicode to text' },
] as const;

/** Characters described one by one; longer text is still escaped in full. */
const CHARACTER_LIMIT = 200;

const STYLE_NOTES: Record<EscapeStyle, string> = {
  'code-points': 'Each code point as U+ and at least four hex digits, separated by spaces.',
  js: 'UTF-16 code units, so characters past U+FFFF take a surrogate pair. Also Java, C# and JSON.',
  'js-braces': 'The code point in braces, for JavaScript since ES2015, and Swift with \\u{...} too.',
  css: 'A backslash and the hex code point, ended by a space, for CSS strings and selectors.',
  'html-hex': 'Numeric character references in hex, for HTML and XML.',
  'html-decimal': 'Numeric character references in decimal, for HTML and XML.',
  python: '\\u and four hex digits, or \\U and eight past U+FFFF. Also C, C++ and Go strings.',
  percent: 'The UTF-8 bytes, each as % and two hex digits, as in URLs.',
};

const DECODE_FOOTER =
  'Reads U+XXXX, \\uXXXX (surrogate pairs too), \\u{X}, \\UXXXXXXXX, \\xXX, CSS \\XXXX, &#xXXXX;, &#NNNN; and ' +
  '%XX bytes as UTF-8, mixed in any order. Spaces, line breaks and commas between escapes are dropped; other ' +
  'text is kept as it is.';

const CHARACTERS_FOOTER =
  'Each character as it is seen, with the code points it is written with, such as an emoji and its skin tone, ' +
  'or a letter and its accent. Character names and Unicode blocks are not shown: they would need large tables ' +
  'built into the app. Tap a character to copy its code points.';

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function TextToUnicodeScreen() {
  const colors = useTheme();
  const [direction, setDirection] = useState<Direction>('encode');
  const [input, setInput] = useState('');
  const [style, setStyle] = useState<EscapeStyle>('code-points');
  const [onlyNonAscii, setOnlyNonAscii] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { copiedKey, copy } = useCopy();

  const text = useDeferredValue(input);
  const escaped = useMemo(() => {
    if (direction !== 'encode' || text === '') return null;
    return STYLE_OPTIONS.map((option) => ({ ...option, output: escapeText(text, option.value, onlyNonAscii) }));
  }, [direction, text, onlyNonAscii]);
  const chosen = escaped?.find((option) => option.value === style);
  const decoded = useMemo(
    () => (direction === 'decode' && text.trim() !== '' ? unicodeToText(text) : null),
    [direction, text],
  );
  const described = direction === 'encode' ? text : decoded?.ok ? decoded.text : '';
  const characters = useMemo(
    () => (described === '' ? null : describeCharacters(described, CHARACTER_LIMIT)),
    [described],
  );

  // Switching direction carries the result over, so it can be checked by converting it back.
  function changeDirection(next: Direction) {
    if (next === direction) return;
    setDirection(next);
    if (chosen) setInput(chosen.output);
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
        title={direction === 'encode' ? 'Text' : 'Escapes or code points'}
        footer={direction === 'decode' ? DECODE_FOOTER : undefined}>
        <TextInput
          accessibilityLabel={direction === 'encode' ? 'Text to show as Unicode' : 'Escapes to convert to text'}
          value={input}
          onChangeText={setInput}
          placeholder={direction === 'encode' ? 'Type or paste text' : 'U+0048 U+0069 or \\u0048\\u0069'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, direction === 'decode' && styles.mono, { color: colors.text }]}
        />
      </Section>

      {direction === 'encode' ? (
        <Section
          title="Escaped"
          footer={
            STYLE_NOTES[style] +
            (style === 'code-points' && onlyNonAscii ? ' This style always lists every character.' : '')
          }>
          <OptionRow label="Style">
            <MenuButton label="Escape style" options={STYLE_OPTIONS} value={style} onChange={setStyle} />
          </OptionRow>
          {chosen ? (
            <ValueRow
              value={chosen.output}
              copied={copiedKey === chosen.value}
              onCopy={() => copy(chosen.value, chosen.output)}
            />
          ) : null}
        </Section>
      ) : null}

      {direction === 'encode' ? (
        <Section
          title="Options"
          footer={
            'Escaping only non-ASCII keeps letters, digits and punctuation from ASCII as they are, except a ' +
            'backslash, % and others that would read as the start of an escape.'
          }>
          <SwitchRow label="Escape only non-ASCII" value={onlyNonAscii} onChange={setOnlyNonAscii} />
          <SwitchRow label="Show every style" value={showAll} onChange={setShowAll} />
        </Section>
      ) : null}

      {escaped && showAll ? (
        <Section title="Every style">
          {escaped.map((option) => (
            <ValueRow
              key={option.value}
              label={option.label}
              layout="stacked"
              value={option.output}
              copied={copiedKey === `all-${option.value}`}
              onCopy={() => copy(`all-${option.value}`, option.output)}
            />
          ))}
        </Section>
      ) : null}

      {decoded && !decoded.ok ? <SectionFooter danger>{decoded.error}</SectionFooter> : null}
      {decoded && decoded.ok ? (
        <Section
          title="Text"
          footer={
            decoded.escapes === 0
              ? 'No escapes or code points found: the text is shown as it is.'
              : `${plural(decoded.escapes, 'escape')} read.`
          }>
          <ValueRow value={decoded.text} copied={copiedKey === 'text'} onCopy={() => copy('text', decoded.text)} />
        </Section>
      ) : null}

      {characters && characters.total > 0 ? (
        <Section
          title={`Characters (${characters.total})`}
          footer={
            (characters.total > CHARACTER_LIMIT
              ? `Showing the first ${CHARACTER_LIMIT} of ${characters.total} characters. `
              : '') + CHARACTERS_FOOTER
          }>
          {characters.characters.map((character, index) => (
            <CharacterRow
              key={index}
              character={character}
              copied={copiedKey === `character-${index}`}
              onCopy={() =>
                copy(`character-${index}`, character.codePoints.map((info) => info.codePoint).join(' '))
              }
            />
          ))}
        </Section>
      ) : null}

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>
    </Screen>
  );
}

function CharacterRow({
  character,
  copied,
  onCopy,
}: {
  character: CharacterInfo;
  copied: boolean;
  onCopy: () => void;
}) {
  const colors = useTheme();
  const codes = character.codePoints.map((info) => info.codePoint).join(' ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${character.visible ? character.display : 'Invisible character'}, ${codes}`}
      accessibilityHint="Copies the code points"
      onPress={onCopy}
      style={({ pressed }) => [styles.characterRow, pressed && { backgroundColor: colors.separator }]}>
      <View style={[styles.glyphBox, { backgroundColor: colors.control }]}>
        {character.visible ? (
          <Text style={[styles.glyph, { color: colors.text }]} numberOfLines={1}>
            {character.display}
          </Text>
        ) : (
          <SymbolView name="eye.slash" size={18} tintColor={colors.textSecondary} />
        )}
      </View>
      <View style={styles.details}>
        {character.codePoints.map((info, index) => (
          <View key={index} style={styles.codePoint}>
            <Text selectable style={[styles.codeLine, { color: colors.text }]}>
              {info.codePoint}
              <Text style={{ color: colors.textSecondary }}>{`  ${info.decimal}`}</Text>
            </Text>
            <Text selectable style={[styles.formsLine, { color: colors.textSecondary }]}>
              {`UTF-16 ${info.utf16}  \u00B7  UTF-8 ${info.utf8}`}
            </Text>
            <Text style={[styles.categoryLine, { color: colors.textSecondary }]}>
              {`${info.categoryName} (${info.category})${info.script ? `, ${info.script}` : ''}`}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.icon}>
        <SymbolView name={copied ? 'checkmark' : 'doc.on.doc'} size={16} tintColor={colors.accent} weight="medium" />
      </View>
    </Pressable>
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
  characterRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 10,
  },
  glyphBox: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: {
    fontSize: 28,
  },
  details: {
    flex: 1,
    gap: 8,
  },
  codePoint: {
    gap: 1,
  },
  codeLine: {
    fontFamily: monoFont,
    fontSize: 15,
  },
  formsLine: {
    fontFamily: monoFont,
    fontSize: 12,
  },
  categoryLine: {
    fontSize: 13,
  },
  icon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
  },
});
