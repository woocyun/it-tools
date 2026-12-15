import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';

import { generateUuids, type UuidVersion } from './uuid';

const VERSIONS = [
  { value: 'v4', label: 'v4' },
  { value: 'v7', label: 'v7' },
] as const;

const MAX_QUANTITY = 20;

function generate(version: UuidVersion, quantity: number) {
  return generateUuids(version, quantity, Crypto.getRandomBytes);
}

export function UuidGeneratorScreen() {
  const [version, setVersion] = useState<UuidVersion>('v4');
  const [quantity, setQuantity] = useState(3);
  const [uuids, setUuids] = useState(() => generate('v4', 3));
  const { copiedKey, copy } = useCopy();

  function update(nextVersion: UuidVersion, nextQuantity: number) {
    setVersion(nextVersion);
    setQuantity(nextQuantity);
    setUuids(generate(nextVersion, nextQuantity));
  }

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Version">
          <SegmentedControl
            label="Version"
            options={VERSIONS}
            value={version}
            onChange={(next) => update(next, quantity)}
          />
        </OptionRow>
        <OptionRow label="Quantity">
          <Stepper
            label="Quantity"
            value={quantity}
            min={1}
            max={MAX_QUANTITY}
            onChange={(next) => update(version, next)}
          />
        </OptionRow>
      </Section>

      <Section
        title="Result"
        footer="Version 4 is fully random. Version 7 begins with a timestamp, so values sort by creation time.">
        {uuids.map((uuid) => (
          <ValueRow
            key={uuid}
            value={uuid}
            copied={copiedKey === uuid}
            onCopy={() => copy(uuid, uuid)}
          />
        ))}
      </Section>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title={copiedKey === 'all' ? 'Copied' : 'Copy all'}
          onPress={() => copy('all', uuids.join('\n'))}
        />
        <Button title="Generate" onPress={() => update(version, quantity)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
