import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { QrCodeBox, qrImageBase64 } from '@/components/qr-code-box';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { encodeQr } from '@/qr/qr';
import { monoFont, useTheme } from '@/theme';

import { type Security, SECURITY_OPTIONS, wifiQrText } from './wifi';

/**
 * Next to a password field, iOS takes a text field for a username and offers saved logins in
 * both. Of the content types React Native passes on, a one-time code is the only one for which
 * iOS offers neither saved passwords nor contact details, so both fields use it.
 */
const nameInput = {
  ...literalTextInput,
  autoComplete: 'off',
  textContentType: 'oneTimeCode',
} as const;

/**
 * The password is a live credential. It lives only in this screen's state: it is not saved,
 * logged or sent, and iOS is asked neither to save it nor to fill in a saved one. WPA and WEP
 * passwords are ASCII, so the ASCII keyboard fits, and like the email keyboard it types quotes
 * and dashes as they are.
 */
const passwordInput = {
  ...nameInput,
  keyboardType: 'ascii-capable',
  passwordRules: '',
} as const;

const SECURITY_FOOTERS: Record<Security, string> = {
  wpa: 'WPA covers WPA2 and WPA3 Personal too. Anyone who scans the code can read the password.',
  wep: 'WEP is outdated and easy to break. Anyone who scans the code can read the password.',
  none: 'An open network has no password.',
};

export function WifiQrCodeGeneratorScreen() {
  const colors = useTheme();
  const [ssid, setSsid] = useState('');
  const [security, setSecurity] = useState<Security>('wpa');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { copiedKey, copy, copyImage } = useCopy();

  const result = useMemo(() => wifiQrText({ ssid, security, password, hidden }), [ssid, security, password, hidden]);
  const text = result.ok ? result.text : null;
  const code = useMemo(() => {
    if (!text) return null;
    // A Wi-Fi code holds at most a few hundred bytes, far less than any level can.
    const encoded = encodeQr(text, 'M');
    return encoded.ok ? encoded.code : null;
  }, [text]);

  // While the password is hidden, so is its place in the encoded text. Copying gives the real text.
  const shownText = result.ok ? (showPassword ? result.text : result.masked) : null;

  const empty = ssid === '' && password === '';
  const message = result.ok ? null : result.message;

  return (
    <Screen>
      <Section title="Network">
        <TextInput
          accessibilityLabel="Network name"
          value={ssid}
          onChangeText={setSsid}
          placeholder="Network name (SSID)"
          placeholderTextColor={colors.textSecondary}
          {...nameInput}
          style={[styles.input, { color: colors.text }]}
        />
        <SwitchRow label="Hidden network" value={hidden} onChange={setHidden} />
      </Section>

      <Section title="Security" footer={SECURITY_FOOTERS[security]}>
        <OptionRow label="Security">
          <SegmentedControl label="Security" options={SECURITY_OPTIONS} value={security} onChange={setSecurity} />
        </OptionRow>
        {security === 'none' ? null : (
          <View style={styles.passwordRow}>
            <TextInput
              accessibilityLabel="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry={!showPassword}
              {...passwordInput}
              style={[styles.input, styles.passwordInput, { color: colors.text }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              hitSlop={8}
              onPress={() => setShowPassword((shown) => !shown)}
              style={styles.eye}>
              <SymbolView name={showPassword ? 'eye.slash' : 'eye'} size={22} tintColor={colors.accent} />
            </Pressable>
          </View>
        )}
      </Section>

      <Section title="QR code">
        <QrCodeBox
          code={code}
          accessibilityLabel="QR code that joins the network"
          placeholder={
            empty || !message ? 'The QR code appears here as you fill in the network.' : message
          }
          error={!result.ok && result.status === 'invalid' ? message : null}
        />
      </Section>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title="Clear"
          disabled={empty && !hidden}
          onPress={() => {
            setSsid('');
            setPassword('');
            setHidden(false);
          }}
        />
        <Button
          title={copiedKey === 'code' ? 'Copied' : 'Copy image'}
          disabled={!code}
          onPress={() => code && copyImage('code', qrImageBase64(code))}
        />
      </View>

      {text && shownText ? (
        <Section title="Encoded text" footer="What the code holds, in the format phone cameras read.">
          <ValueRow value={shownText} copied={copiedKey === 'text'} onCopy={() => copy('text', text)} />
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
  },
  eye: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
