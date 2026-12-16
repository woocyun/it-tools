import { useState } from 'react';
import { StyleSheet, Text, TextInput, useColorScheme, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Slider } from '@/components/slider';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  type Color,
  colorNames,
  contrastLevel,
  contrastRatio,
  formatCmyk,
  formatColor,
  formatContrast,
  formatHex,
  formatHsl,
  formatHwb,
  formatOklab,
  formatOklch,
  formatRgb,
  NOTATION_NAMES,
  parseColor,
} from '@/color/color';

type Syntax = 'spaces' | 'commas';

const SYNTAX_OPTIONS = [
  { value: 'spaces', label: 'Spaces' },
  { value: 'commas', label: 'Commas' },
] as const;

const CHANNELS = [
  { key: 'r', label: 'Red' },
  { key: 'g', label: 'Green' },
  { key: 'b', label: 'Blue' },
] as const;

const WHITE = { r: 255, g: 255, b: 255 };
const BLACK = { r: 0, g: 0, b: 0 };

/** The sliders start here before any color has been read. */
const START_COLOR: Color = { r: 0, g: 0, b: 0, alpha: 1 };

export function ColorConverterScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [syntax, setSyntax] = useState<Syntax>('spaces');
  // The color the sliders show while the input is empty or cannot be read.
  const [lastColor, setLastColor] = useState<Color>(START_COLOR);
  const { copiedKey, copy } = useCopy();

  const result = input.trim() === '' ? null : parseColor(input);
  const color = result?.ok ? result.color : null;
  const sliderColor = color ?? lastColor;
  const commas = syntax === 'commas';

  function changeInput(text: string) {
    setInput(text);
    const parsed = parseColor(text);
    if (parsed.ok) setLastColor(parsed.color);
  }

  /** Writes a color picked with the sliders into the field, in the notation that was typed there. */
  function pick(next: Color) {
    setLastColor(next);
    setInput(formatColor(next, result?.ok ? result.notation : 'hex', result?.ok ? result.commas : false));
  }

  let footer: string | null = null;
  if (result?.ok) {
    const notes = [`Read as ${NOTATION_NAMES[result.notation]}.`];
    if (result.clamped) notes.push('A value outside its range was clamped to it.');
    if (result.outOfGamut) notes.push('This color is outside sRGB, so each channel was clipped to 0–255.');
    footer = notes.join(' ');
  }

  const outputs = color
    ? [
        { label: 'Hex', value: formatHex(color) },
        { label: 'RGB', value: formatRgb(color, commas) },
        { label: 'HSL', value: formatHsl(color, commas) },
        { label: 'HWB', value: formatHwb(color) },
        { label: 'OKLCH', value: formatOklch(color) },
        { label: 'OKLab', value: formatOklab(color) },
        { label: 'CMYK', value: formatCmyk(color, commas) },
        ...colorNames(color).map((name) => ({ label: 'Name', value: name })),
      ]
    : [];

  return (
    <Screen>
      <Section>
        <Swatch color={color} />
      </Section>

      <Section
        title="Color"
        footer={
          result && !result.ok ? (
            <SectionFooter danger>{result.error}</SectionFooter>
          ) : (
            (footer ?? 'A hex code, a CSS color name, or rgb(), hsl(), hwb(), oklch(), oklab() or device-cmyk().')
          )
        }>
        <TextInput
          {...literalTextInput}
          accessibilityLabel="Color"
          value={input}
          onChangeText={changeInput}
          placeholder="#1e90ff, rgb(30 144 255) or red"
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {color ? (
        <>
          <Section
            title="Result"
            footer="Commas apply to RGB, HSL and CMYK; the other notations have no comma form. CMYK here is the simple formula, not a print color profile. Hex keeps alpha in steps of 1/255.">
            <OptionRow label="Syntax">
              <SegmentedControl label="Syntax" options={SYNTAX_OPTIONS} value={syntax} onChange={setSyntax} />
            </OptionRow>
            {outputs.map(({ label, value }) => (
              <ValueRow
                key={`${label}-${value}`}
                label={label}
                layout="stacked"
                value={value}
                copied={copiedKey === `${label}-${value}`}
                onCopy={() => copy(`${label}-${value}`, value)}
              />
            ))}
          </Section>

          <Section
            title="Contrast"
            footer="WCAG 2 contrast ratio as text or background on white and on black. AA needs 4.5:1 for body text and 3:1 for large text; AAA needs 7:1.">
            <ContrastRow color={color} background={WHITE} label="On white" />
            <ContrastRow color={color} background={BLACK} label="On black" />
          </Section>
        </>
      ) : null}

      {/* Under the result, so a color typed in shows its result without scrolling past the sliders. */}
      <Section title="Adjust">
        {CHANNELS.map(({ key, label }) => (
          <SliderRow
            key={key}
            label={label}
            value={sliderColor[key]}
            text={String(sliderColor[key])}
            max={255}
            onChange={(value) => value !== sliderColor[key] && pick({ ...sliderColor, [key]: value })}
          />
        ))}
        <SliderRow
          label="Alpha"
          value={Math.round(sliderColor.alpha * 100)}
          text={`${Math.round(sliderColor.alpha * 100)}%`}
          max={100}
          onChange={(value) =>
            value !== Math.round(sliderColor.alpha * 100) && pick({ ...sliderColor, alpha: value / 100 })
          }
        />
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>
    </Screen>
  );
}

function cssColor({ r, g, b, alpha }: Color): string {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const CHECKER_SIZE = 12;
const CHECKER_COLUMNS = 40;
const CHECKER_ROWS = 10;

/** The color over a checkerboard, so that transparency shows. Empty while there is no color. */
function Swatch({ color }: { color: Color | null }) {
  const dark = useColorScheme() === 'dark';
  const [light, shade] = dark ? ['#3A3A3E', '#26262A'] : ['#FFFFFF', '#D6D6DC'];
  return (
    <View
      style={styles.swatch}
      accessible
      accessibilityLabel={color ? `Swatch of ${formatHex(color)}` : 'Empty swatch'}>
      {Array.from({ length: CHECKER_ROWS }, (_, row) => (
        <View key={row} style={styles.checkerRow}>
          {Array.from({ length: CHECKER_COLUMNS }, (_, column) => (
            <View
              key={column}
              style={[styles.checker, { backgroundColor: (row + column) % 2 === 0 ? light : shade }]}
            />
          ))}
        </View>
      ))}
      {color ? <View style={[StyleSheet.absoluteFill, { backgroundColor: cssColor(color) }]} /> : null}
    </View>
  );
}

function SliderRow({
  label,
  value,
  text,
  max,
  onChange,
}: {
  label: string;
  value: number;
  text: string;
  max: number;
  onChange: (value: number) => void;
}) {
  const colors = useTheme();
  return (
    <View>
      <View style={styles.sliderHeader}>
        <Text style={[styles.sliderLabel, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.sliderValue, { color: colors.textSecondary }]}>{text}</Text>
      </View>
      <Slider label={label} value={value} min={0} max={max} onChange={onChange} />
    </View>
  );
}

function ContrastRow({
  color,
  background,
  label,
}: {
  color: Color;
  background: typeof WHITE;
  label: string;
}) {
  const colors = useTheme();
  const ratio = contrastRatio(color, background);
  const level = contrastLevel(ratio);
  const backgroundColor = cssColor({ ...background, alpha: 1 });
  return (
    <View
      style={styles.contrastRow}
      accessible
      accessibilityLabel={`${label}: ${formatContrast(ratio)}, ${level === 'Fails' ? 'fails WCAG' : `passes ${level}`}`}>
      <View style={[styles.sample, { backgroundColor, borderColor: colors.separator }]}>
        <Text style={[styles.sampleText, { color: cssColor(color) }]}>Aa</Text>
      </View>
      <Text style={[styles.contrastLabel, { color: colors.text }]}>{label}</Text>
      <Text style={[styles.contrastValue, { color: colors.textSecondary }]}>
        {formatContrast(ratio)} · {level}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  swatch: {
    height: CHECKER_SIZE * CHECKER_ROWS,
    overflow: 'hidden',
  },
  checkerRow: {
    flexDirection: 'row',
  },
  checker: {
    width: CHECKER_SIZE,
    height: CHECKER_SIZE,
  },
  input: {
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingHorizontal: 14,
  },
  sliderLabel: {
    fontSize: 16,
  },
  sliderValue: {
    fontFamily: monoFont,
    fontSize: 15,
  },
  contrastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
  },
  sample: {
    width: 44,
    height: 32,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleText: {
    fontSize: 17,
    fontWeight: '600',
  },
  contrastLabel: {
    flex: 1,
    fontSize: 16,
  },
  contrastValue: {
    fontFamily: monoFont,
    fontSize: 15,
  },
  actions: {
    flexDirection: 'row',
  },
});
