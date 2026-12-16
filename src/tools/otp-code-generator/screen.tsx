import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { QrCodeBox, qrImageBase64 } from '@/components/qr-code-box';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceDigestBytes, deviceRandomBytes } from '@/crypto/device';
import { encodeQr } from '@/qr/qr';
import { monoFont, useTheme } from '@/theme';

import {
  checkCode,
  codeWindow,
  DEFAULT_PERIOD,
  generateSecret,
  normalizeSecret,
  groupCode,
  OTP_ALGORITHMS,
  OTP_DIGITS,
  parseCounter,
  parsePeriod,
  parseSecret,
  secondsLeft,
  type CheckResult,
  type CodeWindow,
  type OtpAlgorithm,
  type OtpDigits,
  type OtpType,
} from './otp';
import { buildOtpauthUri, isOtpauthUri, parseOtpauthUri, type OtpSettings } from './otpauth';
import { useClock } from './use-clock';

const TYPES: readonly { value: OtpType; label: string }[] = [
  { value: 'totp', label: 'TOTP' },
  { value: 'hotp', label: 'HOTP' },
];
const ALGORITHMS = OTP_ALGORITHMS.map((algorithm) => ({ value: algorithm, label: algorithm }));
const DIGITS = OTP_DIGITS.map((digits) => ({ value: String(digits) as `${OtpDigits}`, label: String(digits) }));

/** The codes, with the inputs they were computed from. */
type Computed = { key: string; codes: CodeWindow } | { key: string; error: string };

export function OtpCodeGeneratorScreen() {
  const colors = useTheme();
  const [type, setType] = useState<OtpType>('totp');
  const [secretText, setSecretText] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [imported, setImported] = useState(false);
  const [algorithm, setAlgorithm] = useState<OtpAlgorithm>('SHA-1');
  const [digits, setDigits] = useState<OtpDigits>(6);
  const [periodText, setPeriodText] = useState(String(DEFAULT_PERIOD));
  const [counterText, setCounterText] = useState('0');
  const [issuer, setIssuer] = useState('');
  const [account, setAccount] = useState('');
  const [checkText, setCheckText] = useState('');
  const [computed, setComputed] = useState<Computed | null>(null);
  const { copiedKey, copy, copyImage } = useCopy();

  const secret = parseSecret(secretText);
  const period = parsePeriod(periodText);
  const counter = parseCounter(counterText);
  const periodSeconds = period.ok ? period.value : DEFAULT_PERIOD;
  // Re-renders the screen once a period; the countdown ticks on its own.
  const step = useClock(periodSeconds * 1000);
  const center = type === 'totp' ? (period.ok ? step : null) : counter.ok ? counter.value : null;
  const ready = secret.ok && center !== null;
  const settingsKey = `${type}|${periodSeconds}|${secretText}|${algorithm}|${digits}|`;
  const inputsKey = ready ? `${settingsKey}${center}` : null;

  useEffect(() => {
    const key = parseSecret(secretText);
    if (!key.ok || center === null || inputsKey === null) return;
    let current = true;
    codeWindow(key.key, center, { algorithm, digits }, deviceDigestBytes).then(
      (codes) => current && setComputed({ key: inputsKey, codes }),
      (error: unknown) =>
        current && setComputed({ key: inputsKey, error: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      current = false;
    };
  }, [secretText, algorithm, digits, center, inputsKey]);

  // When only the step or counter changed, the old codes stay up until the new ones arrive, so the
  // screen does not flicker. Codes for another secret or other options are never shown.
  const shown = ready && computed !== null && computed.key.startsWith(settingsKey) ? computed : null;
  const codes = shown && 'codes' in shown ? shown.codes : null;

  function applyLink(settings: OtpSettings) {
    setLinkError(null);
    setImported(true);
    setSecretText(settings.secret);
    setType(settings.type);
    setAlgorithm(settings.algorithm);
    setDigits(settings.digits);
    setPeriodText(String(settings.period));
    setCounterText(String(settings.counter));
    setIssuer(settings.issuer);
    setAccount(settings.account);
  }

  /**
   * A link pasted over the field's text is read at once. A link being typed is
   * read when editing ends, since part of one can already be a valid link.
   */
  function changeSecret(text: string) {
    const appended = secretText !== '' && text.startsWith(secretText);
    const pasted = !appended && text.length - secretText.length > 1;
    setImported(false);
    setLinkError(null);
    setSecretText(text);
    if (!pasted || !isOtpauthUri(text)) return;
    const result = parseOtpauthUri(text);
    if (result.ok) applyLink(result.settings);
    else setLinkError(result.error);
  }

  function endSecretEditing(text: string) {
    if (!isOtpauthUri(text)) return;
    const result = parseOtpauthUri(text);
    if (result.ok) applyLink(result.settings);
    else setLinkError(result.error);
  }

  function stepCounter(by: -1 | 1) {
    if (counter.ok) setCounterText(String(Math.max(0, counter.value + by)));
  }

  const secretEmpty = secretText.trim() === '';
  const linkTyped = isOtpauthUri(secretText);
  const secretFooter =
    linkError ??
    (linkTyped
      ? 'Press Return to read the otpauth:// link.'
      : secret.ok
        ? `${imported ? 'Filled in from the otpauth:// link. ' : ''}${secret.note}`
        : secretEmpty
          ? 'Type or paste a Base32 secret or an otpauth:// link, or generate a secret.'
          : secret.error);
  const secretFailed = linkError !== null || (!secret.ok && !secretEmpty && !linkTyped);
  const uri =
    secret.ok && period.ok && counter.ok
      ? buildOtpauthUri({
          type,
          secret: secretText,
          algorithm,
          digits,
          period: period.value,
          counter: counter.value,
          issuer,
          account,
        })
      : null;
  const qr = useMemo(() => (uri === null ? null : encodeQr(uri, 'M')), [uri]);
  const qrCode = qr?.ok ? qr.code : null;
  const qrError = qr && !qr.ok ? `The link is ${qr.length} bytes, more than a QR code holds (${qr.limit}).` : null;

  return (
    <Screen>
      <Section
        title="Secret"
        footer={<SectionFooter danger={secretFailed}>{secretFooter}</SectionFooter>}>
        <TextInput
          accessibilityLabel="Secret"
          value={secretText}
          onChangeText={changeSecret}
          onEndEditing={(event) => endSecretEditing(event.nativeEvent.text)}
          returnKeyType="done"
          placeholder="Base32 secret or otpauth:// link"
          placeholderTextColor={colors.textSecondary}
          {...literalTextInput}
          clearButtonMode="while-editing"
          style={[styles.input, styles.field, { color: colors.text }]}
        />
      </Section>

      <ButtonRow>
        <Button
          variant="secondary"
          title={copiedKey === 'secret' ? 'Copied' : 'Copy'}
          disabled={!secret.ok}
          onPress={() => secret.ok && copy('secret', normalizeSecret(secretText))}
        />
        <Button title="Generate" onPress={() => changeSecret(generateSecret(deviceRandomBytes))} />
      </ButtonRow>

      <Section title="Options">
        <OptionRow label="Type">
          <SegmentedControl label="Type" options={TYPES} value={type} onChange={setType} />
        </OptionRow>
        <OptionRow label="Algorithm">
          <SegmentedControl label="Algorithm" options={ALGORITHMS} value={algorithm} onChange={setAlgorithm} />
        </OptionRow>
        <OptionRow label="Digits">
          <SegmentedControl
            label="Digits"
            options={DIGITS}
            value={`${digits}`}
            onChange={(value) => setDigits(value === '8' ? 8 : 6)}
          />
        </OptionRow>
        {type === 'totp' ? (
          <NumberRow label="Period" unit="seconds" value={periodText} onChange={setPeriodText} />
        ) : (
          <NumberRow label="Counter" value={counterText} onChange={setCounterText} />
        )}
      </Section>
      {type === 'totp' && !period.ok ? <SectionFooter danger>{period.error}</SectionFooter> : null}
      {type === 'hotp' && !counter.ok ? <SectionFooter danger>{counter.error}</SectionFooter> : null}

      {shown && 'error' in shown ? (
        <SectionFooter danger>Could not compute the code: {shown.error}</SectionFooter>
      ) : codes && type === 'totp' ? (
        <Section title="Code" footer="Codes a period before and after are often still accepted, to allow for clock drift.">
          <CodeDisplay code={codes.current} copied={copiedKey === 'current'} onCopy={() => copy('current', codes.current)}>
            <Countdown period={periodSeconds} />
          </CodeDisplay>
          <ValueRow
            label="Previous"
            value={codes.previous === null ? 'None' : groupCode(codes.previous)}
            copied={copiedKey === 'previous'}
            onCopy={() => codes.previous !== null && copy('previous', codes.previous)}
          />
          <ValueRow
            label="Next"
            value={groupCode(codes.next)}
            copied={copiedKey === 'next'}
            onCopy={() => copy('next', codes.next)}
          />
        </Section>
      ) : codes && type === 'hotp' && counter.ok ? (
        <>
          <Section title="Code" footer="Each code is used once; the counter then moves on by one.">
            <CodeDisplay code={codes.current} copied={copiedKey === 'current'} onCopy={() => copy('current', codes.current)}>
              <Text style={[styles.caption, { color: colors.textSecondary }]}>Counter {counter.value}</Text>
            </CodeDisplay>
          </Section>
          <ButtonRow>
            <Button variant="secondary" title="Previous" disabled={counter.value === 0} onPress={() => stepCounter(-1)} />
            <Button variant="secondary" title="Next" onPress={() => stepCounter(1)} />
          </ButtonRow>
        </>
      ) : null}

      {codes ? (
        <Section
          title="Check a code"
          footer={<CheckFooter result={checkCode(checkText, codes, digits)} type={type} counter={center ?? 0} />}>
          <TextInput
            accessibilityLabel="Code to check"
            value={checkText}
            onChangeText={setCheckText}
            placeholder={'0'.repeat(digits)}
            placeholderTextColor={colors.textSecondary}
            {...literalTextInput}
            keyboardType="number-pad"
            textContentType="none"
            style={[styles.input, styles.field, { color: colors.text }]}
          />
        </Section>
      ) : null}

      <Section title="otpauth:// link" footer="The Key Uri Format that authenticator apps read from a QR code.">
        <TextRow label="Issuer" value={issuer} onChange={setIssuer} placeholder="Example" />
        <TextRow label="Account" value={account} onChange={setAccount} placeholder="alice@example.com" />
        {uri !== null ? (
          <ValueRow value={uri} copied={copiedKey === 'uri'} onCopy={() => copy('uri', uri)} />
        ) : null}
      </Section>

      <Section title="QR code" footer="Scan it with an authenticator app to add the account.">
        <QrCodeBox
          code={qrCode}
          accessibilityLabel="QR code of the otpauth:// link"
          placeholder="The QR code appears here once the secret is valid."
          error={qrError}
        />
      </Section>

      <ButtonRow>
        <Button
          variant="secondary"
          title={copiedKey === 'uri' ? 'Copied' : 'Copy link'}
          disabled={uri === null}
          onPress={() => uri !== null && copy('uri', uri)}
        />
        <Button
          title={copiedKey === 'qr' ? 'Copied' : 'Copy image'}
          disabled={qrCode === null}
          onPress={() => qrCode && copyImage('qr', qrImageBase64(qrCode))}
        />
      </ButtonRow>
    </Screen>
  );
}

function CodeDisplay({
  code,
  copied,
  onCopy,
  children,
}: {
  code: string;
  copied: boolean;
  onCopy: () => void;
  children: ReactNode;
}) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Code ${code.split('').join(' ')}`}
      accessibilityHint="Copies the code"
      onPress={onCopy}
      style={({ pressed }) => [styles.codeBox, pressed && { backgroundColor: colors.separator }]}>
      <Text selectable style={[styles.code, { color: colors.text }]}>
        {groupCode(code)}
      </Text>
      {children}
      <Text style={[styles.caption, { color: colors.accent }]}>{copied ? 'Copied' : 'Tap to copy'}</Text>
    </Pressable>
  );
}

/** Ticks once a second on its own, so the rest of the screen does not re-render. */
function Countdown({ period }: { period: number }) {
  const colors = useTheme();
  const second = useClock(1000);
  const left = secondsLeft(second * 1000, period);
  const urgent = left <= 5 && period > 5;
  return (
    <View style={styles.countdown}>
      <View style={[styles.track, { backgroundColor: colors.control }]}>
        <View
          style={[
            styles.bar,
            { width: `${(left / period) * 100}%`, backgroundColor: urgent ? colors.danger : colors.accentFill },
          ]}
        />
      </View>
      <Text style={[styles.caption, { color: urgent ? colors.danger : colors.textSecondary }]}>
        Next code in {left} s
      </Text>
    </View>
  );
}

function CheckFooter({ result, type, counter }: { result: CheckResult; type: OtpType; counter: number }) {
  switch (result.kind) {
    case 'empty':
      return <SectionFooter>Type a code to see whether it matches.</SectionFooter>;
    case 'invalid':
      return <SectionFooter danger>{result.message}</SectionFooter>;
    case 'no-match':
      return <SectionFooter danger>No match: not the current code, nor the one before or after.</SectionFooter>;
    case 'match':
      if (type === 'hotp') {
        const which = counter + result.offset;
        const where = result.offset === 0 ? 'the current counter' : result.offset < 0 ? 'one step before' : 'one step after';
        return <SectionFooter>Matches the code for counter {which}, {where}.</SectionFooter>;
      }
      return (
        <SectionFooter>
          {result.offset === 0
            ? 'Matches the current code.'
            : result.offset < 0
              ? 'Matches the previous code, one period ago.'
              : 'Matches the next code, one period ahead.'}
        </SectionFooter>
      );
  }
}

function NumberRow({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const colors = useTheme();
  return (
    <OptionRow label={label}>
      <View style={styles.numberField}>
        <TextInput
          accessibilityLabel={unit ? `${label} in ${unit}` : label}
          value={value}
          onChangeText={onChange}
          {...literalTextInput}
          keyboardType="number-pad"
          style={[styles.number, { color: colors.text, backgroundColor: colors.control }]}
        />
        {unit ? <Text style={[styles.unit, { color: colors.textSecondary }]}>{unit}</Text> : null}
      </View>
    </OptionRow>
  );
}

function TextRow({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const colors = useTheme();
  const largeText = useLargeText();
  return (
    <OptionRow label={label}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        {...literalTextInput}
        clearButtonMode="while-editing"
        style={[styles.textRowInput, largeText && stackedField, { color: colors.text }]}
      />
    </OptionRow>
  );
}

const styles = StyleSheet.create({
  input: {
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  field: {
    minHeight: 48,
  },
  codeBox: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 20,
    paddingHorizontal: 14,
  },
  code: {
    fontFamily: monoFont,
    fontSize: 44,
    fontWeight: '600',
    letterSpacing: 2,
    fontVariant: ['tabular-nums'],
  },
  caption: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  countdown: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 6,
  },
  track: {
    alignSelf: 'stretch',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  bar: {
    height: 4,
    borderRadius: 2,
  },
  numberField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  number: {
    minWidth: 72,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 8,
    fontFamily: monoFont,
    fontSize: 16,
    textAlign: 'right',
  },
  unit: {
    fontSize: 16,
  },
  textRowInput: {
    flex: 1,
    marginLeft: 16,
    minHeight: 44,
    paddingRight: 6,
    fontSize: 16,
    textAlign: 'right',
  },
});
