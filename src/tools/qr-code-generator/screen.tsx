import { SymbolView } from 'expo-symbols';
import { useDeferredValue, useMemo, useState } from 'react';
import { Image, PixelRatio, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { bytesToBase64 } from '@/encoding/base64';
import { monoFont, useTheme } from '@/theme';

import { qrPng } from './png';
import { encodeQr, ERROR_CORRECTION_LEVELS, type ErrorCorrection } from './qr';

/** Width and height of a copied image, in pixels. */
const COPY_PIXELS = 1024;

export function QrCodeGeneratorScreen() {
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const [input, setInput] = useState('');
  const [level, setLevel] = useState<ErrorCorrection>('M');
  const { copiedKey, copyImage } = useCopy();

  // Drawn at the screen's own resolution, so the image is never scaled and stays sharp.
  const pixels = Math.floor(Math.min(width - 32, 320) * PixelRatio.get());
  const size = pixels / PixelRatio.get();

  // Typing into a long text does not wait for each keystroke to be encoded.
  const text = useDeferredValue(input);
  const result = useMemo(() => (text === '' ? null : encodeQr(text, level)), [text, level]);
  const code = result?.ok ? result.code : null;
  const uri = useMemo(() => (code ? pngUri(qrPng(code, pixels)) : null), [code, pixels]);

  const percent = ERROR_CORRECTION_LEVELS.find(({ value }) => value === level)?.percent;

  return (
    <Screen>
      <Section title="Text" footer="Encoded as UTF-8, exactly as typed.">
        <TextInput
          accessibilityLabel="Text or URL to encode"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste text or a URL"
          placeholderTextColor={colors.textSecondary}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          // The default keyboard, to keep emoji and other scripts. It curls typed quotes.
          keyboardType="default"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section title="QR code">
        {uri ? (
          // White in dark mode too: many scanners cannot read a light code on a dark background.
          <View style={[styles.box, styles.paper, { height: size }]}>
            <Image
              accessible
              accessibilityRole="image"
              accessibilityLabel="QR code of the text"
              accessibilityIgnoresInvertColors
              source={{ uri }}
              fadeDuration={0}
              style={{ width: size, height: size }}
            />
          </View>
        ) : (
          <View style={[styles.box, { height: size }]}>
            <SymbolView
              name={result ? 'exclamationmark.triangle' : 'qrcode'}
              size={44}
              tintColor={colors.textSecondary}
            />
            {result && !result.ok ? (
              <Text style={[styles.message, { color: colors.danger }]}>
                {`The text is ${result.length.toLocaleString('en-US')} bytes long. A QR code at level ${level} holds up to ${result.limit.toLocaleString('en-US')}.`}
                {level === 'L' ? null : ' Lower levels hold more.'}
              </Text>
            ) : (
              <Text style={[styles.message, { color: colors.textSecondary }]}>
                The QR code appears here as you type.
              </Text>
            )}
          </View>
        )}
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'code' ? 'Copied' : 'Copy image'}
          disabled={!code}
          onPress={() => code && copyImage('code', bytesToBase64(qrPng(code, COPY_PIXELS)))}
        />
      </View>

      <Section
        title="Error correction"
        footer={`Scans with up to about ${percent}% of the code dirty or damaged. Higher levels make a denser code.`}>
        <OptionRow label="Level">
          <SegmentedControl label="Level" options={ERROR_CORRECTION_LEVELS} value={level} onChange={setLevel} />
        </OptionRow>
      </Section>
    </Screen>
  );
}

function pngUri(png: Uint8Array): string {
  return `data:image/png;base64,${bytesToBase64(png)}`;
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
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  paper: {
    backgroundColor: '#FFFFFF',
  },
  message: {
    maxWidth: 290,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
