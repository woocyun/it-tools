import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { Image, PixelRatio, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { bytesToBase64 } from '@/encoding/base64';
import { qrPng } from '@/qr/png';
import type { QrCode } from '@/qr/qr';
import { useTheme } from '@/theme';

/** Width and height of a copied image, in pixels. */
const COPY_PIXELS = 1024;

type QrCodeBoxProps = {
  /** The code to show, or null to show `placeholder` or `error` in its place. */
  code: QrCode | null;
  /** What the code holds, read by VoiceOver. */
  accessibilityLabel: string;
  /** Shown while there is nothing to encode yet. */
  placeholder: string;
  /** Shown instead of the placeholder when the input cannot be encoded. */
  error?: string | null;
};

/**
 * A QR code drawn in a card row, as large as fits up to 320 points, or a message in its
 * place. Put it in a `Section`.
 */
export function QrCodeBox({ code, accessibilityLabel, placeholder, error }: QrCodeBoxProps) {
  const colors = useTheme();
  const { width } = useWindowDimensions();

  // Drawn at the screen's own resolution, so the image is never scaled and stays sharp.
  const pixels = Math.floor(Math.min(width - 32, 320) * PixelRatio.get());
  const size = pixels / PixelRatio.get();
  const uri = useMemo(() => (code ? `data:image/png;base64,${bytesToBase64(qrPng(code, pixels))}` : null), [code, pixels]);

  if (uri) {
    return (
      // White in dark mode too: many scanners cannot read a light code on a dark background.
      <View style={[styles.box, styles.paper, { height: size }]}>
        <Image
          accessible
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
          accessibilityIgnoresInvertColors
          source={{ uri }}
          fadeDuration={0}
          style={{ width: size, height: size }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.box, { height: size }]}>
      <SymbolView name={error ? 'exclamationmark.triangle' : 'qrcode'} size={44} tintColor={colors.textSecondary} />
      <Text style={[styles.message, { color: error ? colors.danger : colors.textSecondary }]}>{error ?? placeholder}</Text>
    </View>
  );
}

/** The code as a PNG large enough to print, in Base64, for `copyImage` from `useCopy`. */
export function qrImageBase64(code: QrCode): string {
  return bytesToBase64(qrPng(code, COPY_PIXELS));
}

const styles = StyleSheet.create({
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
});
