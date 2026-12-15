import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  addressForms,
  formatFirstOctet,
  lookupMac,
  MAC_EXAMPLE,
  REGISTRATION_AUTHORITY,
  vendorTable,
  type Assignment,
  type MacLookup,
  type Vendor,
  type VendorTable,
} from './lookup';

const REGISTRY_BITS = { 'MA-L': 24, 'MA-M': 28, 'MA-S': 36 } as const;

const DIVIDED = 'The IEEE divides this block into smaller MA-M and MA-S assignments for other organizations.';

type CopyRow = (key: string, label: string, value: string, layout?: 'inline' | 'stacked') => ReactNode;

/** A line of text in a card, for results that are not values to copy. */
function Message({ children }: { children: string }) {
  const colors = useTheme();
  return <Text style={[styles.message, { color: colors.text }]}>{children}</Text>;
}

function registryText(assignment: Assignment) {
  return `${assignment.registry} (${REGISTRY_BITS[assignment.registry]}-bit)`;
}

function VendorSection({ vendor, group, row }: { vendor: Vendor; group: boolean; row: CopyRow }) {
  switch (vendor.kind) {
    case 'local':
      return (
        <Section title="Vendor">
          <Message>
            No vendor: this address is locally administered. It was set by software or a network administrator, not
            assigned by the IEEE to a maker. Phones use random addresses like this for Wi-Fi privacy, as do virtual
            machines and containers.
          </Message>
        </Section>
      );
    case 'more-digits':
      return (
        <Section
          title="Vendor"
          footer={`${DIVIDED} Type at least ${vendor.digits} hex digits to find which one.`}>
          {row('block', 'Block', vendor.block.assignment)}
          {row('blockOrg', 'Organization', REGISTRATION_AUTHORITY, 'stacked')}
        </Section>
      );
    case 'not-found':
      return vendor.block ? (
        <Section
          title="Vendor"
          footer={`${DIVIDED} This address is in none of them: it may be in the older IAB registry, which the app does not include, or not assigned yet.`}>
          {row('block', 'Block', vendor.block.assignment)}
          {row('blockOrg', 'Organization', REGISTRATION_AUTHORITY, 'stacked')}
        </Section>
      ) : (
        <Section title="Vendor">
          <Message>Not in the IEEE registries: this prefix has not been assigned, or was assigned after the data below.</Message>
        </Section>
      );
    case 'found': {
      const [match, ...within] = vendor.assignments;
      const notes = [
        `A block of ${match.size.toLocaleString('en-US')} addresses.`,
        group ? 'A group address: looked up with its I/G bit cleared, in the block of the organization that set it up.' : null,
        match.organizations.length > 1 ? 'The registry lists this assignment for more than one organization.' : null,
        match.organizations.includes('Private')
          ? 'The organization pays the IEEE to keep its name off the public listing.'
          : null,
        within.length > 0
          ? `Part of ${within[0].assignment}, a block the IEEE divides into smaller assignments.`
          : null,
      ].filter((note) => note !== null);
      return (
        <Section title="Vendor" footer={notes.join(' ')}>
          {match.organizations.map((organization, index) =>
            row(`org${index}`, 'Organization', organization, 'stacked'),
          )}
          {row('assignment', 'Assignment', match.assignment)}
          {row('registry', 'Registry', registryText(match))}
        </Section>
      );
    }
  }
}

function Result({ result, row }: { result: Extract<MacLookup, { kind: 'ok' }>; row: CopyRow }) {
  const { bits } = result;
  const broadcast = result.hex === 'ffffffffffff';
  return (
    <>
      <VendorSection vendor={result.vendor} group={bits.group} row={row} />

      <Section title="Address" footer={result.special}>
        {addressForms(result.hex, result.complete).map((form) => row(`form${form.label}`, form.label, form.value))}
      </Section>

      <Section
        title="First octet"
        footer={
          'Bit 0 (I/G) is set for group addresses: multicast and broadcast. Bit 1 (U/L) is set for addresses ' +
          'assigned locally rather than by the IEEE.'
        }>
        {row('octet', 'Bits', formatFirstOctet(bits.firstOctet))}
        {row(
          'cast',
          'I/G bit',
          broadcast ? 'Broadcast' : bits.group ? 'Multicast (group)' : 'Unicast (individual)',
        )}
        {row('admin', 'U/L bit', bits.local ? 'Locally administered' : 'Globally unique')}
      </Section>
    </>
  );
}

export function MacAddressLookupScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [table, setTable] = useState<VendorTable | null>(null);
  const { copiedKey, copy } = useCopy();

  // Reads the table once the screen is up, so that neither opening the app nor the first lookup waits for it. Text
  // typed before then reads it at once.
  useEffect(() => {
    const timer = setTimeout(() => setTable(vendorTable()), 0);
    return () => clearTimeout(timer);
  }, []);

  const result = useMemo(() => lookupMac(input, vendorTable), [input]);

  const row: CopyRow = (key, label, value, layout = 'inline') => (
    <ValueRow
      key={key}
      label={label}
      value={value}
      layout={layout}
      copied={copiedKey === key}
      onCopy={() => copy(key, value)}
    />
  );

  let footer: ReactNode =
    'Any format: colons, hyphens, Cisco dots or plain hex, in either case. The first three octets are enough.';
  if (result.kind === 'invalid') footer = <SectionFooter danger>{result.error}</SectionFooter>;
  else if (result.kind === 'short') footer = 'Type at least three octets (six hex digits) to look up the vendor.';

  return (
    <Screen>
      <Section title="MAC address" footer={footer}>
        <TextInput
          {...literalTextInput}
          accessibilityLabel="MAC address"
          value={input}
          onChangeText={setInput}
          placeholder={MAC_EXAMPLE}
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.kind === 'ok' ? <Result result={result} row={row} /> : null}

      <View>
        <SectionFooter>
          {table ? `Vendor data from the IEEE registry, ${table.date}.` : 'Reading the vendor data\u2026'}
        </SectionFooter>
      </View>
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
  message: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 15,
    lineHeight: 20,
  },
});
