import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceRandomBytes } from '@/crypto/device';
import { formatMac, type MacSeparator } from '@/network/mac';
import { monoFont, useTheme } from '@/theme';

import { generateMacs, MAC_BYTES, MAX_QUANTITY, readPrefix, type PrefixInput } from './generator';

type SeparatorOption = 'colon' | 'hyphen' | 'dot' | 'none';
type Case = 'lower' | 'upper';

const SEPARATORS = [
  { value: 'colon', label: ':' },
  { value: 'hyphen', label: '-' },
  { value: 'dot', label: '.' },
  { value: 'none', label: 'None' },
] as const;

const SEPARATOR_TEXT: Record<SeparatorOption, MacSeparator> = { colon: ':', hyphen: '-', dot: '.', none: '' };

const CASES = [
  { value: 'lower', label: 'abc' },
  { value: 'upper', label: 'ABC' },
] as const;

const PREFIX_EXAMPLE = '00:00:5E';

function generate(quantity: number, prefix: PrefixInput): Uint8Array[] {
  if (prefix.kind === 'invalid') return [];
  return generateMacs(quantity, prefix.kind === 'prefix' ? prefix.bytes : null, deviceRandomBytes);
}

function PrefixFooter({ prefix }: { prefix: PrefixInput }) {
  switch (prefix.kind) {
    case 'none':
      return (
        <SectionFooter>
          Leave empty for locally administered unicast addresses: the second-lowest bit of the first byte is set and
          the lowest is cleared, so the second hex digit is 2, 6, A or E. No manufacturer is ever assigned these, so
          they cannot clash with real hardware, which makes them the safe choice for virtual machines and testing.
        </SectionFooter>
      );
    case 'invalid':
      return <SectionFooter danger>{prefix.error}</SectionFooter>;
    case 'prefix': {
      const kept = prefix.bytes.length;
      const random = MAC_BYTES - kept;
      return (
        <>
          <SectionFooter>
            Keeps the first {kept === 1 ? 'byte' : `${kept} bytes`} and randomizes the other{' '}
            {random === 1 ? 'byte' : `${random}`}.
            {prefix.local
              ? ' The prefix is locally administered.'
              : ' The prefix is universally administered: use only an OUI assigned to you, or one set aside for documentation.'}
          </SectionFooter>
          {prefix.multicast ? (
            <SectionFooter danger>
              The prefix sets the multicast bit (the lowest bit of the first byte), so these are group addresses. A
              network card cannot use one as its own address.
            </SectionFooter>
          ) : null}
        </>
      );
    }
  }
}

export function MacAddressGeneratorScreen() {
  const colors = useTheme();
  const [quantity, setQuantity] = useState(5);
  const [separator, setSeparator] = useState<SeparatorOption>('colon');
  const [letterCase, setLetterCase] = useState<Case>('lower');
  const [prefixText, setPrefixText] = useState('');
  const [macs, setMacs] = useState(() => generate(5, { kind: 'none' }));
  const { copiedKey, copy } = useCopy();

  const prefix = readPrefix(prefixText);
  const addresses = macs.map((mac) => formatMac(mac, SEPARATOR_TEXT[separator], letterCase === 'upper'));

  function changeQuantity(next: number) {
    setQuantity(next);
    setMacs(generate(next, prefix));
  }

  function changePrefix(text: string) {
    setPrefixText(text);
    setMacs(generate(quantity, readPrefix(text)));
  }

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Quantity">
          <Stepper label="Quantity" value={quantity} min={1} max={MAX_QUANTITY} onChange={changeQuantity} />
        </OptionRow>
        <OptionRow label="Separator">
          <SegmentedControl label="Separator" options={SEPARATORS} value={separator} onChange={setSeparator} />
        </OptionRow>
        <OptionRow label="Case">
          <SegmentedControl label="Case" options={CASES} value={letterCase} onChange={setLetterCase} />
        </OptionRow>
      </Section>

      <Section title="Prefix" footer={<PrefixFooter prefix={prefix} />}>
        <TextInput
          {...literalTextInput}
          accessibilityLabel="Prefix to keep, optional"
          value={prefixText}
          onChangeText={changePrefix}
          placeholder={`Optional, such as ${PREFIX_EXAMPLE}`}
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {addresses.length > 0 ? (
        <Section
          title={addresses.length === 1 ? 'MAC address' : `${addresses.length} MAC addresses`}
          footer={separator === 'dot' ? 'Dots group the digits in fours, as Cisco writes them.' : undefined}>
          {addresses.map((address) => (
            <ValueRow
              key={address}
              value={address}
              copied={copiedKey === address}
              onCopy={() => copy(address, address)}
            />
          ))}
        </Section>
      ) : null}

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title={copiedKey === 'all' ? 'Copied' : 'Copy all'}
          disabled={addresses.length === 0}
          onPress={() => copy('all', addresses.join('\n'))}
        />
        <Button
          title="Generate"
          disabled={prefix.kind === 'invalid'}
          onPress={() => setMacs(generate(quantity, prefix))}
        />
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
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
