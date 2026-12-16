import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { deviceRandomBytes } from '@/crypto/device';
import { monoFont, useTheme } from '@/theme';

import {
  checkRange,
  COMMON_PORT_NUMBERS,
  COMMON_PORTS,
  DYNAMIC_PORTS,
  FIRST_USER_PORT,
  generatePorts,
  MAX_QUANTITY,
  readPort,
  USER_PORTS,
  type RangeCheck,
} from './ports';

type RangeKind = 'user' | 'dynamic' | 'custom';

const RANGES = [
  { value: 'user', label: 'User' },
  { value: 'dynamic', label: 'Dynamic' },
  { value: 'custom', label: 'Custom' },
] as const;

const NO_SKIPPED: ReadonlySet<number> = new Set();

const SKIP_FOOTER = `Leaves out ports that popular services and development tools listen on by default: ${COMMON_PORTS.map(
  (entry) => entry.port,
).join(', ')}.`;

type Settings = {
  kind: RangeKind;
  minText: string;
  maxText: string;
  quantity: number;
  skipCommon: boolean;
};

function readSettings({ kind, minText, maxText }: Settings): { min: number | null; max: number | null } {
  if (kind === 'user') return USER_PORTS;
  if (kind === 'dynamic') return DYNAMIC_PORTS;
  return { min: readPort(minText), max: readPort(maxText) };
}

function check(settings: Settings): RangeCheck {
  const { min, max } = readSettings(settings);
  return checkRange(min, max, settings.quantity, settings.skipCommon ? COMMON_PORT_NUMBERS : NO_SKIPPED);
}

/** New ports for the settings, in ascending order, or none if the range cannot supply them. */
function generate(settings: Settings): number[] {
  if (!check(settings).ok) return [];
  const { min, max } = readSettings(settings) as { min: number; max: number };
  const skipped = settings.skipCommon ? COMMON_PORT_NUMBERS : NO_SKIPPED;
  return generatePorts({ min, max }, settings.quantity, skipped, deviceRandomBytes).sort((a, b) => a - b);
}

const INITIAL: Settings = {
  kind: 'user',
  minText: String(USER_PORTS.min),
  maxText: String(USER_PORTS.max),
  quantity: 5,
  skipCommon: true,
};

function RangeFooter({ settings, result }: { settings: Settings; result: RangeCheck }) {
  switch (settings.kind) {
    case 'user':
      return (
        <SectionFooter>
          Ports {USER_PORTS.min} to {USER_PORTS.max}, the user or registered ports. IANA registers services in this
          range, but most numbers go unused on any one machine, so it is the usual place for a development server.
        </SectionFooter>
      );
    case 'dynamic':
      return (
        <SectionFooter>
          Ports {DYNAMIC_PORTS.min} to {DYNAMIC_PORTS.max}, the dynamic or private ports (RFC 6335). Nothing is
          registered here, but systems also use them for the local end of outgoing connections, so one may be in use
          for a moment.
        </SectionFooter>
      );
    case 'custom': {
      const min = readPort(settings.minText);
      return (
        <>
          {result.ok ? (
            <SectionFooter>
              Any range from 1 to 65535. This one has {result.available === 1 ? '1 port' : `${result.available} ports`}{' '}
              to choose from.
            </SectionFooter>
          ) : (
            <SectionFooter danger>{result.error}</SectionFooter>
          )}
          {min !== null && min >= 1 && min < FIRST_USER_PORT ? (
            <SectionFooter>
              Ports below {FIRST_USER_PORT} are the system ports: on many systems a server needs extra privileges to
              listen on one.
            </SectionFooter>
          ) : null}
        </>
      );
    }
  }
}

export function RandomPortGeneratorScreen() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [settings, setSettings] = useState(INITIAL);
  const [ports, setPorts] = useState(() => generate(INITIAL));
  const { copiedKey, copy } = useCopy();

  const result = check(settings);
  const texts = ports.map(String);

  function change(next: Partial<Settings>) {
    const updated = { ...settings, ...next };
    setSettings(updated);
    setPorts(generate(updated));
  }

  const numberField = {
    ...literalTextInput,
    keyboardType: 'number-pad',
    placeholderTextColor: colors.textSecondary,
    clearButtonMode: 'while-editing',
    returnKeyType: 'done',
    maxLength: 5,
    style: [styles.number, largeText && stackedField, { color: colors.text }],
  } as const;

  return (
    <Screen>
      <Section title="Range" footer={<RangeFooter settings={settings} result={result} />}>
        <OptionRow label="Ports">
          <SegmentedControl label="Port range" options={RANGES} value={settings.kind} onChange={(kind) => change({ kind })} />
        </OptionRow>
        {settings.kind === 'custom' ? (
          <OptionRow label="Minimum">
            <TextInput
              {...numberField}
              accessibilityLabel="Minimum port"
              value={settings.minText}
              onChangeText={(minText) => change({ minText })}
              placeholder={String(USER_PORTS.min)}
            />
          </OptionRow>
        ) : null}
        {settings.kind === 'custom' ? (
          <OptionRow label="Maximum">
            <TextInput
              {...numberField}
              accessibilityLabel="Maximum port"
              value={settings.maxText}
              onChangeText={(maxText) => change({ maxText })}
              placeholder={String(USER_PORTS.max)}
            />
          </OptionRow>
        ) : null}
      </Section>

      <Section title="Options" footer={settings.skipCommon ? SKIP_FOOTER : 'Every port in the range can come up.'}>
        <OptionRow label="Quantity">
          <Stepper
            label="Quantity"
            value={settings.quantity}
            min={1}
            max={MAX_QUANTITY}
            onChange={(quantity) => change({ quantity })}
          />
        </OptionRow>
        <SwitchRow label="Skip common ports" value={settings.skipCommon} onChange={(skipCommon) => change({ skipCommon })} />
      </Section>

      {texts.length > 0 ? (
        <Section
          title={texts.length === 1 ? 'Port' : `${texts.length} ports`}
          footer="All different, from the device's secure random source. A port can still be taken by something running on your machine.">
          {texts.map((port) => (
            <ValueRow key={port} value={port} copied={copiedKey === port} onCopy={() => copy(port, port)} />
          ))}
        </Section>
      ) : null}

      <ButtonRow>
        <Button
          variant="secondary"
          title={copiedKey === 'all' ? 'Copied' : 'Copy all'}
          disabled={texts.length === 0}
          onPress={() => copy('all', texts.join('\n'))}
        />
        <Button title="Generate" disabled={!result.ok} onPress={() => setPorts(generate(settings))} />
      </ButtonRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  number: {
    flex: 1,
    minHeight: 44,
    paddingLeft: 14,
    paddingRight: 6,
    fontFamily: monoFont,
    fontSize: 17,
    textAlign: 'right',
  },
});
