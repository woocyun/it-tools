import { useState } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, useColorScheme, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { type Color, formatHex } from '@/color/color';
import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { previewPage } from './preview-page';
import {
  autoFontSize,
  base64DataUri,
  cleanText,
  imgTag,
  percentDataUri,
  placeholderSvg,
  readColor,
  readPixels,
  type Reading,
  SIZE_PRESETS,
  sizeLabel,
} from './svg-placeholder';

const CUSTOM = 'custom';

const PRESETS = [
  ...SIZE_PRESETS.map(({ width, height }) => ({
    value: `${width}x${height}`,
    label: width === height ? `Square ${sizeLabel(width, height)}` : sizeLabel(width, height),
  })),
  { value: CUSTOM, label: 'Custom' },
];

const PREVIEW_MAX_HEIGHT = 320;
const PREVIEW_MIN_HEIGHT = 80;

/**
 * Allows only the page the preview is given, so nothing is loaded and nothing is opened in another app.
 */
function onlyThePreviewPage(request: WebViewNavigation): boolean {
  return request.url === 'about:blank' && request.navigationType === 'other';
}

function firstError(readings: Reading<unknown>[]): string | null {
  for (const reading of readings) if (!reading.ok) return reading.error;
  return null;
}

function Swatch({ color }: { color: Color | null }) {
  const colors = useTheme();
  return (
    <View
      style={[
        styles.swatch,
        { borderColor: colors.separator, backgroundColor: color ? formatHex(color) : 'transparent' },
      ]}
    />
  );
}

export function SvgPlaceholderGeneratorScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const dark = useColorScheme() === 'dark';
  const [widthText, setWidthText] = useState('640');
  const [heightText, setHeightText] = useState('480');
  const [backgroundText, setBackgroundText] = useState('#cccccc');
  const [foregroundText, setForegroundText] = useState('#555555');
  const [textInput, setTextInput] = useState('');
  const [fontSizeText, setFontSizeText] = useState('');
  const [radiusText, setRadiusText] = useState('0');
  const [previewWidth, setPreviewWidth] = useState(0);
  const { copiedKey, copy } = useCopy();

  const width = readPixels(widthText, 'Width');
  const height = readPixels(heightText, 'Height');
  const background = readColor(backgroundText, 'Background');
  const foreground = readColor(foregroundText, 'Text color');
  const fontSize: Reading<number | null> = fontSizeText.trim() === '' ? { ok: true, value: null } : readPixels(fontSizeText, 'Font size');
  const radius = readPixels(radiusText, 'Corner radius', 0);

  const sizeError = firstError([width, height]);
  const colorError = firstError([background, foreground]);
  const textError = firstError([fontSize, radius]);

  const text = width.ok && height.ok && textInput === '' ? sizeLabel(width.value, height.value) : textInput;
  const autoSize = width.ok && height.ok ? autoFontSize(cleanText(text), width.value, height.value) : null;

  let result = null;
  if (width.ok && height.ok && background.ok && foreground.ok && fontSize.ok && radius.ok) {
    const svg = placeholderSvg({
      width: width.value,
      height: height.value,
      background: background.value,
      foreground: foreground.value,
      text,
      fontSize: fontSize.value,
      radius: radius.value,
    });
    result = {
      svg,
      percent: percentDataUri(svg),
      base64: base64DataUri(svg),
      img: imgTag(svg, width.value, height.value, text),
      width: width.value,
      height: height.value,
    };
  }

  const page = result ? previewPage(result.base64, colors.card, dark) : null;
  const previewHeight = result
    ? Math.round(
        Math.min(PREVIEW_MAX_HEIGHT, Math.max(PREVIEW_MIN_HEIGHT, (previewWidth * result.height) / result.width)),
      )
    : 0;

  const preset = PRESETS.find((option) => option.value === `${widthText.trim()}x${heightText.trim()}`)?.value ?? CUSTOM;

  function choosePreset(value: string) {
    if (value === CUSTOM) return;
    const [presetWidth, presetHeight] = value.split('x');
    setWidthText(presetWidth);
    setHeightText(presetHeight);
  }

  function field(props: TextInputProps & { accessibilityLabel: string }) {
    return (
      <TextInput
        placeholderTextColor={colors.textSecondary}
        clearButtonMode="while-editing"
        returnKeyType="done"
        {...literalTextInput}
        style={[styles.input, largeText && stackedField, { color: colors.text }]}
        {...props}
      />
    );
  }

  return (
    <Screen>
      <Section
        title="Size"
        footer={
          sizeError ? <SectionFooter danger>{sizeError}</SectionFooter> : 'In pixels, from 1 to 10,000.'
        }>
        <OptionRow label="Preset">
          <MenuButton label="Size preset" options={PRESETS} value={preset} onChange={choosePreset} />
        </OptionRow>
        <OptionRow label="Width">
          {field({
            accessibilityLabel: 'Width in pixels',
            value: widthText,
            onChangeText: setWidthText,
            placeholder: 'Width',
            keyboardType: 'number-pad',
          })}
        </OptionRow>
        <OptionRow label="Height">
          {field({
            accessibilityLabel: 'Height in pixels',
            value: heightText,
            onChangeText: setHeightText,
            placeholder: 'Height',
            keyboardType: 'number-pad',
          })}
        </OptionRow>
      </Section>

      <Section
        title="Colors"
        footer={
          colorError ? (
            <SectionFooter danger>{colorError}</SectionFooter>
          ) : (
            'Any CSS color, such as #ccc, rgb(0 0 0 / 50%), hsl(210 40% 90%) or a color name.'
          )
        }>
        <OptionRow label="Background">
          {field({
            accessibilityLabel: 'Background color',
            value: backgroundText,
            onChangeText: setBackgroundText,
            placeholder: '#cccccc',
          })}
          <Swatch color={background.ok ? background.value : null} />
        </OptionRow>
        <OptionRow label="Text">
          {field({
            accessibilityLabel: 'Text color',
            value: foregroundText,
            onChangeText: setForegroundText,
            placeholder: '#555555',
          })}
          <Swatch color={foreground.ok ? foreground.value : null} />
        </OptionRow>
      </Section>

      <Section
        title="Text"
        footer={
          textError ? (
            <SectionFooter danger>{textError}</SectionFooter>
          ) : (
            'Leave the text empty to show the size, or type a space for none. Leave the font size empty to fit the text.'
          )
        }>
        <TextInput
          accessibilityLabel="Text on the image"
          value={textInput}
          onChangeText={setTextInput}
          placeholder={width.ok && height.ok ? sizeLabel(width.value, height.value) : 'Text'}
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          {...literalTextInput}
          style={[styles.textInput, { color: colors.text }]}
        />
        <OptionRow label="Font size">
          {field({
            accessibilityLabel: 'Font size in pixels',
            value: fontSizeText,
            onChangeText: setFontSizeText,
            placeholder: autoSize === null ? 'Auto' : `Auto (${autoSize})`,
            keyboardType: 'number-pad',
          })}
        </OptionRow>
        <OptionRow label="Corner radius">
          {field({
            accessibilityLabel: 'Corner radius in pixels',
            value: radiusText,
            onChangeText: setRadiusText,
            placeholder: '0',
            keyboardType: 'number-pad',
          })}
        </OptionRow>
      </Section>

      <Section title="Preview" footer={result ? `Scaled to fit. ${sizeLabel(result.width, result.height)} pixels.` : undefined}>
        {result && page ? (
          <View onLayout={(event) => setPreviewWidth(event.nativeEvent.layout.width)}>
            {previewWidth > 0 ? (
              <WebView
                accessibilityLabel={`Preview of the placeholder image, ${text}`}
                source={{ html: page }}
                originWhitelist={['*']}
                onShouldStartLoadWithRequest={onlyThePreviewPage}
                javaScriptEnabled={false}
                allowsLinkPreview={false}
                dataDetectorTypes="none"
                incognito
                cacheEnabled={false}
                fraudulentWebsiteWarningEnabled={false}
                allowsBackForwardNavigationGestures={false}
                scrollEnabled={false}
                mediaPlaybackRequiresUserAction
                style={{ height: previewHeight, backgroundColor: colors.card }}
              />
            ) : null}
          </View>
        ) : (
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            The preview appears once the options are valid.
          </Text>
        )}
      </Section>

      {result ? (
        <Section title="Output" footer="Tap a value to copy it.">
          <ValueRow label="SVG" layout="stacked" value={result.svg} copied={copiedKey === 'svg'} onCopy={() => copy('svg', result.svg)} />
          <ValueRow
            label="Data URI"
            layout="stacked"
            value={result.percent}
            copied={copiedKey === 'percent'}
            onCopy={() => copy('percent', result.percent)}
          />
          <ValueRow
            label="Data URI (Base64)"
            layout="stacked"
            value={result.base64}
            copied={copiedKey === 'base64'}
            onCopy={() => copy('base64', result.base64)}
          />
          <ValueRow
            label="HTML <img>"
            layout="stacked"
            value={result.img}
            copied={copiedKey === 'img'}
            onCopy={() => copy('img', result.img)}
          />
        </Section>
      ) : null}

      <ButtonRow>
        <Button
          variant="secondary"
          title="Reset"
          onPress={() => {
            setWidthText('640');
            setHeightText('480');
            setBackgroundText('#cccccc');
            setForegroundText('#555555');
            setTextInput('');
            setFontSizeText('');
            setRadiusText('0');
          }}
        />
        <Button
          title={copiedKey === 'svg' ? 'Copied' : 'Copy SVG'}
          disabled={!result}
          onPress={() => result && copy('svg', result.svg)}
        />
      </ButtonRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    minHeight: 44,
    paddingLeft: 14,
    paddingRight: 6,
    fontFamily: monoFont,
    fontSize: 17,
    textAlign: 'right',
  },
  textInput: {
    minHeight: 56,
    paddingHorizontal: 14,
    fontSize: 17,
  },
  swatch: {
    width: 28,
    height: 28,
    marginLeft: 6,
    marginRight: 6,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  message: {
    padding: 14,
    fontSize: 15,
  },
});
