import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceDigestBytes, deviceRandomBytes } from '@/crypto/device';
import { parseMac } from '@/network/mac';
import { monoFont, useTheme } from '@/theme';

import { checkUla, eui64ForHash, randomGlobalId, sha1GlobalId, SUBNET_COUNT, ulaPrefix, type UlaCheck } from './ula';

type Method = 'random' | 'sha1';

const METHODS = [
  { value: 'random', label: 'Random' },
  { value: 'sha1', label: 'SHA-1' },
] as const;

const METHOD_NOTES: Record<Method, string> = {
  random:
    "The 40-bit Global ID comes straight from the device's secure random source. RFC 4193 allows any good " +
    'random source; its SHA-1 method is only one way to get random bits.',
  sha1:
    'RFC 4193 section 3.2.2: SHA-1 of the current time and an EUI-64, keeping the last 40 bits. Enter a MAC address ' +
    "to use, or leave it empty to use random bits in its place. The app never reads the device's own MAC address.",
};

const MAC_EXAMPLE = '00:00:5e:00:53:01';
const CHECK_EXAMPLE = 'fd12:3456:789a::/48';

const SUBNETS = SUBNET_COUNT.toLocaleString('en-US');

function CheckResult({ result, input }: { result: UlaCheck; input: string }) {
  const { copiedKey, copy } = useCopy();
  const row = (label: string, value: string) => (
    <ValueRow key={label} label={label} value={value} copied={copiedKey === label} onCopy={() => copy(label, value)} />
  );

  switch (result.kind) {
    case 'invalid':
      return input.trim() === '' ? null : <SectionFooter danger>{result.error}</SectionFooter>;
    case 'reserved':
      return (
        <Section
          title="Check result"
          footer={
            <SectionFooter danger>
              Not for local assignment. fc00::/8 is reserved for a centrally assigned half of the ULA range that
              was never defined; local networks use fd00::/8.
            </SectionFooter>
          }>
          {row('Address', result.address)}
        </Section>
      );
    case 'other':
      return (
        <Section title="Check result" footer={`Not a unique local address: this is ${result.description}.`}>
          {row('Address', result.address)}
        </Section>
      );
    case 'ula':
      return (
        <Section
          title="Check result"
          footer={
            <>
              <SectionFooter>In fd00::/8: a locally assigned unique local address.</SectionFooter>
              {result.warnings.map((warning) => (
                <SectionFooter key={warning} danger>
                  {warning}
                </SectionFooter>
              ))}
            </>
          }>
          {row('Global ID', result.prefix.globalId)}
          {row('Subnet ID', result.subnetId)}
          {row('/48 prefix', result.prefix.prefix)}
          {row('/64 subnet', result.subnet)}
          {result.interfaceId ? row('Interface ID', result.interfaceId) : null}
        </Section>
      );
  }
}

export function Ipv6UlaGeneratorScreen() {
  const colors = useTheme();
  const [method, setMethod] = useState<Method>('random');
  const [macText, setMacText] = useState('');
  const [globalId, setGlobalId] = useState(() => randomGlobalId(deviceRandomBytes));
  const [hashError, setHashError] = useState<string | null>(null);
  const [checkInput, setCheckInput] = useState('');
  const { copiedKey, copy } = useCopy();
  // Counts requests so that a slow hash cannot replace a newer result.
  const latest = useRef(0);

  const mac = macText.trim() === '' ? null : parseMac(macText);
  const macInvalid = macText.trim() !== '' && mac === null;
  const prefix = ulaPrefix(globalId);
  const check = checkUla(checkInput);

  function generate(nextMethod: Method) {
    const request = ++latest.current;
    setHashError(null);
    if (nextMethod === 'random') {
      setGlobalId(randomGlobalId(deviceRandomBytes));
      return;
    }
    if (macInvalid) return;
    sha1GlobalId(Date.now(), eui64ForHash(mac, deviceRandomBytes), deviceDigestBytes).then(
      (id) => {
        if (request === latest.current) setGlobalId(id);
      },
      (error: unknown) => {
        if (request === latest.current) setHashError(error instanceof Error ? error.message : String(error));
      },
    );
  }

  function changeMethod(nextMethod: Method) {
    setMethod(nextMethod);
    generate(nextMethod);
  }

  const results = [
    { key: 'prefix', label: 'Prefix', value: prefix.prefix, note: `Your site: ${SUBNETS} /64 subnets` },
    { key: 'first', label: 'First /64 subnet', value: prefix.firstSubnet, note: 'Subnet ID 0000' },
    { key: 'last', label: 'Last /64 subnet', value: prefix.lastSubnet, note: 'Subnet ID ffff' },
  ];

  return (
    <Screen>
      <Section
        title="Method"
        footer={
          macInvalid ? (
            <SectionFooter danger>
              Not a MAC address. Use six pairs of hex digits, such as {MAC_EXAMPLE}, or an EUI-64.
            </SectionFooter>
          ) : (
            METHOD_NOTES[method]
          )
        }>
        <OptionRow label="Global ID">
          <SegmentedControl label="Method" options={METHODS} value={method} onChange={changeMethod} />
        </OptionRow>
        {method === 'sha1' ? (
          <TextInput
            {...literalTextInput}
            accessibilityLabel="MAC address, optional"
            value={macText}
            onChangeText={setMacText}
            placeholder="Optional MAC address"
            placeholderTextColor={colors.textSecondary}
            clearButtonMode="while-editing"
            returnKeyType="done"
            style={[styles.input, { color: colors.text }]}
          />
        ) : null}
      </Section>

      <Section
        title="Unique local prefix"
        footer={
          hashError ? (
            <SectionFooter danger>{hashError}</SectionFooter>
          ) : (
            'fd00::/8, then the Global ID, then a 16-bit subnet ID. Give each network a /64 from this /48.'
          )
        }>
        {results.map((result) => (
          <ValueRow
            key={result.key}
            label={result.label}
            value={result.value}
            layout="stacked"
            note={result.note}
            copied={copiedKey === result.key}
            onCopy={() => copy(result.key, result.value)}
          />
        ))}
        <ValueRow
          label="Global ID"
          value={prefix.globalId}
          copied={copiedKey === 'globalId'}
          onCopy={() => copy('globalId', prefix.globalId)}
        />
        <ValueRow
          label="/64 subnets"
          value={SUBNETS}
          copied={copiedKey === 'count'}
          onCopy={() => copy('count', String(SUBNET_COUNT))}
        />
      </Section>

      <View style={styles.actions}>
        <Button title="Generate" disabled={method === 'sha1' && macInvalid} onPress={() => generate(method)} />
      </View>

      <Section title="Check a prefix" footer="An IPv6 address or prefix, such as one already in use.">
        <TextInput
          {...literalTextInput}
          accessibilityLabel="IPv6 address or prefix to check"
          value={checkInput}
          onChangeText={setCheckInput}
          placeholder={CHECK_EXAMPLE}
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>
      <CheckResult result={check} input={checkInput} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 17,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
