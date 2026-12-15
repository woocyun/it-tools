import { SymbolView } from 'expo-symbols';
import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';

import { artText, describeLayout, layoutBits, renderFiglet, type LayoutMode } from './figlet';
import { FONT_CHOICES, loadFont, type FontId } from './fonts';

const LAYOUTS: readonly { value: LayoutMode; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'full', label: 'Full' },
  { value: 'fitted', label: 'Fitted' },
  { value: 'smushed', label: 'Smushed' },
];

type Width = 'none' | '40' | '60' | '80';

const WIDTHS: readonly { value: Width; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: '40', label: '40' },
  { value: '60', label: '60' },
  { value: '80', label: '80' },
];

const PLACEHOLDER = '?';

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function AsciiArtTextScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [fontId, setFontId] = useState<FontId>('standard');
  const [layout, setLayout] = useState<LayoutMode>('default');
  const [width, setWidth] = useState<Width>('none');
  const { copiedKey, copy } = useCopy();

  const text = useDeferredValue(input);
  const font = useMemo(() => loadFont(fontId), [fontId]);
  const result = useMemo(
    () =>
      text === ''
        ? null
        : renderFiglet(font, text, {
            layout,
            maxWidth: width === 'none' ? undefined : Number(width),
            placeholder: PLACEHOLDER,
          }),
    [font, text, layout, width],
  );
  const art = result ? artText(result.lines) : '';
  const columns = art === '' ? 0 : Math.max(...art.split('\n').map((line) => line.length));
  const fontName = FONT_CHOICES.find((choice) => choice.value === fontId)?.label ?? fontId;

  const fontLayout = describeLayout(layoutBits(font, 'default'));
  const layoutFooter =
    `Default is the font's own layout; for ${fontName}: ${fontLayout[0].toLowerCase()}${fontLayout.slice(1)}. ` +
    'Full keeps every letter whole, fitted moves letters together until they touch, and smushed overlaps them by ' +
    'one more column. A line width breaks the text at spaces, or inside a word too long for a line.';

  return (
    <Screen>
      <Section
        title="Text"
        footer="The fonts have the printable ASCII characters and Ä Ö Ü ä ö ü ß. A new line starts a new banner.">
        <TextInput
          accessibilityLabel="Text to draw"
          value={input}
          onChangeText={setInput}
          placeholder="Type text"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section title="Options" footer={layoutFooter}>
        <OptionRow label="Font">
          <MenuButton label="Font" options={FONT_CHOICES} value={fontId} onChange={setFontId} />
        </OptionRow>
        <OptionRow label="Layout">
          <SegmentedControl label="Layout" options={LAYOUTS} value={layout} onChange={setLayout} />
        </OptionRow>
        <OptionRow label="Line width">
          <SegmentedControl label="Line width" options={WIDTHS} value={width} onChange={setWidth} />
        </OptionRow>
      </Section>

      {result && art !== '' ? (
        <Section
          title="ASCII art"
          footer={
            `${plural(art.split('\n').length, 'line')}, ${plural(columns, 'column')} wide.` +
            (result.missing.length > 0
              ? ` ${fontName} has no ${result.missing.join(' ')}, drawn as ${PLACEHOLDER}: only ASCII characters ` +
                'and Ä Ö Ü ä ö ü ß can be drawn.'
              : '')
          }>
          <View style={styles.block}>
            <View style={styles.blockHeader}>
              <Text style={[styles.blockLabel, { color: colors.textSecondary }]}>{fontName}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy ASCII art"
                onPress={() => copy('art', art)}
                hitSlop={8}
                style={({ pressed }) => [styles.copyButton, pressed && styles.pressed]}>
                <SymbolView
                  name={copiedKey === 'art' ? 'checkmark' : 'doc.on.doc'}
                  size={15}
                  tintColor={colors.accent}
                  weight="medium"
                />
                <Text style={[styles.copyText, { color: colors.accent }]}>
                  {copiedKey === 'art' ? 'Copied' : 'Copy'}
                </Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.blockScroll}>
              <Text
                selectable
                accessibilityLabel={`ASCII art of ${text}`}
                style={[styles.art, { color: colors.text }]}>
                {art}
              </Text>
            </ScrollView>
          </View>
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
    minHeight: 80,
    maxHeight: 200,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  block: {
    paddingLeft: 14,
    paddingRight: 10,
    paddingTop: 6,
    paddingBottom: 12,
    gap: 6,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
  },
  blockLabel: {
    fontSize: 13,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  copyText: {
    fontSize: 15,
  },
  pressed: {
    opacity: 0.5,
  },
  blockScroll: {
    paddingRight: 14,
    paddingBottom: 4,
  },
  art: {
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 13,
  },
  actions: {
    flexDirection: 'row',
  },
});
