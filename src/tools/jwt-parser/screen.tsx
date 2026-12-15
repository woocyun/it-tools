import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';

import { formatDuration, formatLocalTime, parseJwt, validityAt, type Claim, type DecodedPart } from './jwt';

type Display = 'claims' | 'json';

const VIEWS = [
  { value: 'claims', label: 'Claims' },
  { value: 'json', label: 'JSON' },
] as const;

export function JwtParserScreen() {
  const colors = useTheme();
  const [view, setView] = useState<Display>('claims');
  const [input, setInput] = useState('');
  const { copiedKey, copy } = useCopy();

  // Typing into a long token does not wait for each keystroke to be decoded.
  const text = useDeferredValue(input);
  const result = useMemo(() => parseJwt(text), [text]);
  const now = useNow(result?.kind === 'signed');

  const parts =
    result?.kind === 'signed'
      ? [
          { key: 'header', title: 'Header', part: result.header },
          { key: 'payload', title: 'Payload', part: result.payload },
        ]
      : result?.kind === 'encrypted'
        ? [{ key: 'header', title: 'Header', part: result.header }]
        : [];

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Show">
          <SegmentedControl label="Show" options={VIEWS} value={view} onChange={setView} />
        </OptionRow>
      </Section>

      <Section
        title="Token"
        footer='Decodes the token without verifying its signature. A leading "Bearer" and line breaks are ignored.'>
        <TextInput
          accessibilityLabel="JSON Web Token to decode"
          value={input}
          onChangeText={setInput}
          placeholder="Paste a JSON Web Token"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result?.kind === 'error' ? <SectionFooter danger>{result.message}</SectionFooter> : null}
      {result?.kind === 'encrypted' ? (
        <SectionFooter>
          This is an encrypted token (JWE). Its claims cannot be read without the key, so only its header is shown.
        </SectionFooter>
      ) : null}

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>

      {result?.kind === 'signed' ? (
        <Section title="Status">
          <TimeStatus payload={result.payload} now={now} />
          <SignatureStatus algorithm={result.algorithm} signature={result.signature} />
        </Section>
      ) : null}

      {view === 'claims' ? (
        <>
          {parts.map(({ key, title, part }) => (
            <Section key={key} title={title}>
              {part.claims.length === 0 ? (
                <ListRow title="No claims" subtitle="This is an empty JSON object." />
              ) : (
                part.claims.map((claim, index) => {
                  const copyKey = `${key}-${index}`;
                  return (
                    <ValueRow
                      key={copyKey}
                      label={claim.label ? `${claim.name} · ${claim.label}` : claim.name}
                      layout="stacked"
                      value={claim.type === 'string' && claim.value === '' ? '""' : preview(claim.value)}
                      note={noteFor(claim)}
                      copied={copiedKey === copyKey}
                      onCopy={() => copy(copyKey, claim.value)}
                    />
                  );
                })
              )}
            </Section>
          ))}
          {result?.kind === 'signed' && result.signature !== '' ? (
            <Section title="Signature" footer="In Base64url, as it is in the token. It is not checked.">
              <ValueRow
                value={result.signature}
                copied={copiedKey === 'signature'}
                onCopy={() => copy('signature', result.signature)}
              />
            </Section>
          ) : null}
        </>
      ) : (
        parts.map(({ key, title, part }) => (
          <JsonPart
            key={key}
            title={title}
            part={part}
            copied={copiedKey === `${key}-json`}
            onCopy={() => copy(`${key}-json`, part.json)}
          />
        ))
      )}
    </Screen>
  );
}

/** The time now, in seconds, kept up to date while `ticking`, so a token can be seen to expire. */
function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now() / 1000);
    // The time kept from before may be old by now, so catch up at once.
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [ticking]);
  return now;
}

function noteFor(claim: Claim): string | undefined {
  if (claim.time) return claim.time.ok ? formatLocalTime(claim.time.seconds) : claim.time.reason;
  if (claim.type === 'string' && claim.value === '') return 'An empty string';
  return undefined;
}

function TimeStatus({ payload, now }: { payload: DecodedPart; now: number }) {
  const validity = validityAt(payload, now);
  if (validity.state === 'expired') {
    return (
      <ListRow
        icon="clock.badge.xmark"
        title="Expired"
        subtitle={`${formatDuration(now - validity.exp)} ago, at ${formatLocalTime(validity.exp)}`}
      />
    );
  }
  if (validity.state === 'not-yet-valid') {
    return (
      <ListRow
        icon="clock.badge.exclamationmark"
        title="Not valid yet"
        subtitle={`Valid in ${formatDuration(validity.nbf - now)}, at ${formatLocalTime(validity.nbf)}`}
      />
    );
  }
  if (validity.exp !== null) {
    return (
      <ListRow
        icon="clock.badge.checkmark"
        title="Not expired"
        subtitle={`Expires in ${formatDuration(validity.exp - now)}, at ${formatLocalTime(validity.exp)}`}
      />
    );
  }
  const hasExp = payload.claims.some((claim) => claim.name === 'exp');
  return (
    <ListRow
      icon="clock"
      title="No expiry time"
      subtitle={hasExp ? 'Its exp claim is not a time.' : 'The payload has no exp claim.'}
    />
  );
}

function SignatureStatus({ algorithm, signature }: { algorithm: string | null; signature: string }) {
  if (algorithm === 'none' && signature === '') {
    return (
      <ListRow
        icon="exclamationmark.triangle"
        title="Not signed"
        subtitle={'Its alg is "none" and it has no signature, so anyone could have made or changed it.'}
      />
    );
  }
  if (signature === '') {
    return (
      <ListRow
        icon="exclamationmark.triangle"
        title="No signature"
        subtitle={`The signature part is empty, although the header names ${algorithm ?? 'no algorithm'}.`}
      />
    );
  }
  const signedWith =
    algorithm === null ? 'The header names no algorithm.' : `The header says it is signed with ${algorithm}.`;
  return (
    <ListRow
      icon="signature"
      title="Signature not verified"
      subtitle={`${signedWith} This tool only decodes, so it cannot tell whether the token is genuine.`}
    />
  );
}

function JsonPart({
  title,
  part,
  copied,
  onCopy,
}: {
  title: string;
  part: DecodedPart;
  copied: boolean;
  onCopy: () => void;
}) {
  const shown = preview(part.json);
  return (
    <>
      {/* Above the JSON, which can be long. */}
      <View style={styles.actions}>
        <Button title={copied ? 'Copied' : `Copy ${title.toLowerCase()}`} onPress={onCopy} />
      </View>
      <Section title={title} footer={shown === part.json ? undefined : 'Only the start is shown. Copying takes all of it.'}>
        <ValueRow value={shown} copied={copied} onCopy={onCopy} />
      </Section>
    </>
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
