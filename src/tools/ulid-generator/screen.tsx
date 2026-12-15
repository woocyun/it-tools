import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Stepper } from '@/components/stepper';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';

import { generateUlids } from './ulid';

const MAX_QUANTITY = 20;
const DEFAULT_QUANTITY = 3;

function generate(quantity: number) {
  return generateUlids(quantity, Crypto.getRandomBytes);
}

export function UlidGeneratorScreen() {
  const [quantity, setQuantity] = useState(DEFAULT_QUANTITY);
  const [ulids, setUlids] = useState(() => generate(DEFAULT_QUANTITY));
  const { copiedKey, copy } = useCopy();

  function update(nextQuantity: number) {
    setQuantity(nextQuantity);
    setUlids(generate(nextQuantity));
  }

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Quantity">
          <Stepper label="Quantity" value={quantity} min={1} max={MAX_QUANTITY} onChange={update} />
        </OptionRow>
      </Section>

      <Section
        title="Result"
        footer="The first 10 characters hold the time and the other 16 are random, so values sort by creation time.">
        {ulids.map((ulid) => (
          <ValueRow
            key={ulid}
            value={ulid}
            copied={copiedKey === ulid}
            onCopy={() => copy(ulid, ulid)}
          />
        ))}
      </Section>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title={copiedKey === 'all' ? 'Copied' : 'Copy all'}
          onPress={() => copy('all', ulids.join('\n'))}
        />
        <Button title="Generate" onPress={() => update(quantity)} />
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
