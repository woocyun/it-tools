import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { decodeHeader, encodeCredentials } from './basic-auth';

type Mode = 'encode' | 'decode';

const MODES = [
  { value: 'encode', label: 'Encode' },
  { value: 'decode', label: 'Decode' },
] as const;

/**
 * Next to a password field, iOS takes a text field for a username and offers saved logins in
 * both. Of the content types React Native passes on, a one-time code is the only one for which
 * iOS offers neither saved passwords nor contact details, so both fields use it.
 */
const credentialInput = {
  ...literalTextInput,
  autoComplete: 'off',
  textContentType: 'oneTimeCode',
} as const;

/** Leaves out the email keyboard, which would offer saved addresses in a password field. */
const passwordInput = {
  ...credentialInput,
  keyboardType: 'ascii-capable',
  passwordRules: '',
} as const;

const SAFETY =
  'Base64 is an encoding, not encryption: anyone who sees the header can read the password, so send it only over HTTPS. ' +
  'Nothing you type here is saved or sent.';

/**
 * The credentials are live secrets. They live only in this screen's state: they are not saved,
 * logged or sent, and iOS is asked neither to save them nor to fill in saved ones.
 */
export function BasicAuthGeneratorScreen() {
  const colors = useTheme();
  const [mode, setMode] = useState<Mode>('encode');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [header, setHeader] = useState('');
  const { copiedKey, copy } = useCopy();

  const encoded = username === '' && password === '' ? null : encodeCredentials(username, password);
  const decoded = header.trim() === '' ? null : decodeHeader(header);

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Mode">
          <SegmentedControl label="Mode" options={MODES} value={mode} onChange={setMode} />
        </OptionRow>
      </Section>

      {mode === 'encode' ? (
        <>
          <Section
            title="Credentials"
            footer="Encoded as UTF-8 before Base64, as RFC 7617 recommends.">
            <TextInput
              accessibilityLabel="Username"
              value={username}
              onChangeText={setUsername}
              placeholder="Username"
              placeholderTextColor={colors.textSecondary}
              {...credentialInput}
              style={[styles.input, { color: colors.text }]}
            />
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
          </Section>

          {encoded?.warnings.map((warning) => (
            <SectionFooter key={warning} danger>
              {warning}
            </SectionFooter>
          ))}

          {encoded ? (
            <Section title="Header" footer={SAFETY}>
              <ValueRow
                label="Value"
                layout="stacked"
                value={encoded.value}
                copied={copiedKey === 'value'}
                onCopy={() => copy('value', encoded.value)}
              />
              <ValueRow
                label="Header line"
                layout="stacked"
                value={encoded.header}
                copied={copiedKey === 'header'}
                onCopy={() => copy('header', encoded.header)}
              />
              <ValueRow
                label="curl"
                layout="stacked"
                value={encoded.curl}
                note="Replace the address with your own."
                copied={copiedKey === 'curl'}
                onCopy={() => copy('curl', encoded.curl)}
              />
            </Section>
          ) : (
            <SectionFooter>{SAFETY}</SectionFooter>
          )}

          <View style={styles.actions}>
            <Button
              variant="secondary"
              title="Clear"
              disabled={!encoded}
              onPress={() => {
                setUsername('');
                setPassword('');
              }}
            />
          </View>
        </>
      ) : (
        <>
          <Section
            title="Header"
            footer='With or without "Authorization:" in front. The scheme name can be in any case.'>
            <TextInput
              accessibilityLabel="Authorization header to decode"
              value={header}
              onChangeText={setHeader}
              placeholder="Basic dXNlcjpwYXNz"
              placeholderTextColor={colors.textSecondary}
              multiline
              {...literalTextInput}
              autoComplete="off"
              style={[styles.input, styles.multiline, { color: colors.text }]}
            />
          </Section>

          {decoded && !decoded.ok ? <SectionFooter danger>{decoded.error}</SectionFooter> : null}

          {decoded?.ok ? (
            <Section
              title="Credentials"
              footer={
                decoded.charset === 'UTF-8'
                  ? 'Split at the first colon. Read as UTF-8.'
                  : 'Split at the first colon. The bytes are not UTF-8, so they are read as ISO-8859-1, as older clients send them.'
              }>
              <ValueRow
                label="Username"
                layout="stacked"
                value={decoded.username}
                copied={copiedKey === 'username'}
                onCopy={() => copy('username', decoded.username)}
              />
              <ValueRow
                label="Password"
                layout="stacked"
                value={decoded.password}
                copied={copiedKey === 'password'}
                onCopy={() => copy('password', decoded.password)}
              />
            </Section>
          ) : null}

          <SectionFooter>{SAFETY}</SectionFooter>

          <View style={styles.actions}>
            <Button variant="secondary" title="Clear" disabled={header === ''} onPress={() => setHeader('')} />
          </View>
        </>
      )}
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
  multiline: {
    minHeight: 104,
    maxHeight: 240,
    textAlignVertical: 'top',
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
