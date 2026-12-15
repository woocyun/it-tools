import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { QrCodeBox, qrImageBase64 } from '@/components/qr-code-box';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { encodeQr, ERROR_CORRECTION_LEVELS, type ErrorCorrection } from '@/qr/qr';
import { monoFont, useTheme } from '@/theme';

export function QrCodeGeneratorScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [level, setLevel] = useState<ErrorCorrection>('M');
  const { copiedKey, copyImage } = useCopy();

  // Typing into a long text does not wait for each keystroke to be encoded.
  const text = useDeferredValue(input);
  const result = useMemo(() => (text === '' ? null : encodeQr(text, level)), [text, level]);
  const code = result?.ok ? result.code : null;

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
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section title="QR code">
        <QrCodeBox
          code={code}
          accessibilityLabel="QR code of the text"
          placeholder="The QR code appears here as you type."
          error={
            result && !result.ok
              ? `The text is ${result.length.toLocaleString('en-US')} bytes long. A QR code at level ${level} holds up to ${result.limit.toLocaleString('en-US')}.` +
                (level === 'L' ? '' : ' Lower levels hold more.')
              : null
          }
        />
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'code' ? 'Copied' : 'Copy image'}
          disabled={!code}
          onPress={() => code && copyImage('code', qrImageBase64(code))}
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
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
