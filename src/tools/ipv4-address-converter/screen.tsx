import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { FORM_NAMES, formatAddress, readAddress } from './convert';
import { addressKind, type AddressKind } from './special-purpose';

const EXAMPLE = '192.0.2.1';

/** Values too long to sit beside their label on a phone. */
const STACKED = new Set(['binary', 'ipv4-mapped', 'ipv4-mapped-hex']);

const REGISTRY_DATES: Record<string, string> = {
  'IANA IPv4 Special-Purpose Address Registry': ', as updated on 8 December 2026',
};

function kindRows(kind: AddressKind | null): { label: string; value: string }[] {
  if (!kind) return [{ label: 'Type', value: 'Public' }];
  const rows = [
    { label: 'Type', value: kind.kind },
    { label: 'Name', value: kind.name },
    { label: 'Block', value: kind.block },
    { label: 'Defined in', value: kind.rfc },
  ];
  if (kind.globallyReachable !== null) {
    rows.push({ label: 'Globally reachable', value: kind.globallyReachable ? 'Yes' : 'No' });
  }
  return rows;
}

export function Ipv4AddressConverterScreen() {
  const colors = useTheme();
  const [input, setInput] = useState(EXAMPLE);
  const { copiedKey, copy } = useCopy();
  const result = readAddress(input);
  const kind = result.state === 'ok' ? addressKind(result.value) : null;

  let footer;
  if (result.state === 'error') {
    footer = <SectionFooter danger>{result.error}</SectionFooter>;
  } else if (result.state === 'incomplete') {
    footer = `Keep typing: this looks like ${FORM_NAMES[result.form]}.`;
  } else if (result.state === 'ok') {
    footer = `Read as ${FORM_NAMES[result.form]}.`;
  } else {
    footer =
      'Dotted decimal, a decimal or 0x hex number, dotted hex, 32 bits of binary, or an IPv4-mapped IPv6 address. Dotted hex needs a letter or 0x, or it reads as dotted decimal.';
  }

  return (
    <Screen>
      <Section title="Address" footer={footer}>
        <TextInput
          {...literalTextInput}
          accessibilityLabel="IPv4 address"
          value={input}
          onChangeText={setInput}
          placeholder={`${EXAMPLE}, 0xC0000201 or ::ffff:${EXAMPLE}`}
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result.state === 'ok' ? (
        <>
          <Section title="Forms">
            {formatAddress(result.value).map(({ key, label, value }) => (
              <ValueRow
                key={key}
                label={label}
                value={value}
                layout={STACKED.has(key) ? 'stacked' : 'inline'}
                copied={copiedKey === key}
                onCopy={() => copy(key, value)}
              />
            ))}
          </Section>

          <Section
            title="Address type"
            footer={
              kind
                ? `From the ${kind.registry}${REGISTRY_DATES[kind.registry] ?? ''}.`
                : 'Not in the IANA special-purpose or multicast registries: an ordinary unicast address.'
            }>
            {kindRows(kind).map(({ label, value }) => (
              <ValueRow
                key={label}
                label={label}
                value={value}
                copied={copiedKey === `kind-${label}`}
                onCopy={() => copy(`kind-${label}`, value)}
              />
            ))}
          </Section>
        </>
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
