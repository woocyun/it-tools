import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { calculateSubnet, type Subnet } from './subnet';

const EXAMPLE = '192.0.2.10/26';

/** Rows of the result. Counts are shown with digit grouping but copied as plain digits. */
function rows(subnet: Subnet): { label: string; value: string; copyValue?: string }[] {
  return [
    { label: 'Network', value: subnet.cidr },
    { label: 'Netmask', value: subnet.netmask },
    { label: 'Wildcard', value: subnet.wildcard },
    { label: 'Broadcast', value: subnet.broadcast ?? 'None' },
    { label: 'First host', value: subnet.firstHost },
    { label: 'Last host', value: subnet.lastHost },
    {
      label: 'Usable hosts',
      value: subnet.usableHosts.toLocaleString('en-US'),
      copyValue: String(subnet.usableHosts),
    },
    {
      label: 'Addresses',
      value: subnet.totalAddresses.toLocaleString('en-US'),
      copyValue: String(subnet.totalAddresses),
    },
  ];
}

export function Ipv4SubnetCalculatorScreen() {
  const colors = useTheme();
  const [input, setInput] = useState(EXAMPLE);
  const { copiedKey, copy } = useCopy();
  const result = calculateSubnet(input);

  return (
    <Screen>
      <Section
        title="Address"
        footer={
          result.ok ? (
            <SectionFooter>CIDR notation, or an address followed by a netmask.</SectionFooter>
          ) : (
            <SectionFooter danger={input.trim() !== ''}>{result.error}</SectionFooter>
          )
        }>
        <TextInput
          accessibilityLabel="Address and prefix"
          value={input}
          onChangeText={setInput}
          placeholder={EXAMPLE}
          placeholderTextColor={colors.textSecondary}
          keyboardType="numbers-and-punctuation"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.ok ? (
        <Section title="Result">
          {rows(result.subnet).map((row) => (
            <ValueRow
              key={row.label}
              label={row.label}
              value={row.value}
              copied={copiedKey === row.label}
              onCopy={() => copy(row.label, row.copyValue ?? row.value)}
            />
          ))}
        </Section>
      ) : null}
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
});
