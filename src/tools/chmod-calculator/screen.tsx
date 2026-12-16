import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  type Access,
  ACCESS,
  describeMode,
  formatChmodSymbolic,
  formatOctal,
  formatSymbolic,
  parseMode,
  permissionBit,
  SETGID,
  SETUID,
  STICKY,
  type Who,
  WHO,
  withBit,
} from './chmod';

/** A common mode to start from: the owner can do anything, everyone else can read and run. */
const START_MODE = 0o755;

const WHO_LABELS: Record<Who, string> = { owner: 'Owner', group: 'Group', others: 'Others' };
const ACCESS_LABELS: Record<Access, string> = { read: 'Read', write: 'Write', execute: 'Execute' };
const ACCESS_LETTERS: Record<Access, string> = { read: 'r', write: 'w', execute: 'x' };

const SPECIAL_BITS = [
  { label: 'Setuid', bit: SETUID },
  { label: 'Setgid', bit: SETGID },
  { label: 'Sticky', bit: STICKY },
] as const;

export function ChmodCalculatorScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  // The mode the toggles show while the field is empty or cannot be read.
  const [lastMode, setLastMode] = useState(START_MODE);
  const { copiedKey, copy } = useCopy();

  const result = input.trim() === '' ? null : parseMode(input);
  const mode = result?.ok ? result.mode : lastMode;

  function changeInput(text: string) {
    setInput(text);
    const parsed = parseMode(text);
    if (parsed.ok) setLastMode(parsed.mode);
  }

  /** Writes a mode set with the toggles into the field, in the notation that was typed there. */
  function pick(next: number) {
    setLastMode(next);
    setInput(
      result?.ok && result.notation === 'symbolic' ? result.fileType + formatSymbolic(next) : formatOctal(next),
    );
  }

  const octal = formatOctal(mode);
  const outputs = [
    { label: 'Octal', value: octal },
    { label: 'Symbolic', value: formatSymbolic(mode) },
    { label: 'Command', value: `chmod ${octal} file` },
    { label: 'Symbolic command', value: `chmod ${formatChmodSymbolic(mode)} file` },
  ];

  return (
    <Screen>
      <Section
        title="Mode"
        footer={
          result && !result.ok ? (
            <SectionFooter danger>{result.error}</SectionFooter>
          ) : (
            'Octal, such as 755 or 4755, or as ls -l prints it, such as rwxr-xr-x or drwxr-xr-x.'
          )
        }>
        <TextInput
          {...literalTextInput}
          accessibilityLabel="Mode"
          value={input}
          onChangeText={changeInput}
          placeholder="755 or rwxr-xr-x"
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section title="Permissions">
        <PermissionGrid mode={mode} onChange={pick} />
      </Section>

      <Section
        title="Special bits"
        footer="Setuid and setgid run a program as its owner or group. Setgid on a directory gives new files its group; sticky lets only their owners delete them.">
        {SPECIAL_BITS.map(({ label, bit }) => (
          <SwitchRow
            key={label}
            label={label}
            value={(mode & bit) !== 0}
            onChange={(on) => pick(withBit(mode, bit, on))}
          />
        ))}
      </Section>

      <Section title="Result" footer={describeMode(mode).join(' ')}>
        {outputs.map(({ label, value }) => (
          <ValueRow
            key={label}
            label={label}
            layout="stacked"
            value={value}
            copied={copiedKey === label}
            onCopy={() => copy(label, value)}
          />
        ))}
      </Section>

      <ButtonRow>
        <Button
          variant="secondary"
          title="Reset"
          disabled={input === '' && lastMode === START_MODE}
          onPress={() => {
            setInput('');
            setLastMode(START_MODE);
          }}
        />
      </ButtonRow>
    </Screen>
  );
}

/** Read, write and execute toggles for owner, group and others, as a 3 by 3 grid. */
/**
 * The grid's text grows with the text size only up to this, so the three columns and the row
 * labels still fit on a phone and no word is split. 1.3 times 16 points is about 21 points.
 */
const GRID_MAX_FONT_SCALE = 1.3;

function PermissionGrid({ mode, onChange }: { mode: number; onChange: (mode: number) => void }) {
  const colors = useTheme();
  return (
    <View style={styles.grid}>
      <View style={styles.gridRow}>
        <View style={styles.gridLabel} />
        {ACCESS.map((access) => (
          <Text key={access} maxFontSizeMultiplier={GRID_MAX_FONT_SCALE} style={[styles.columnLabel, { color: colors.textSecondary }]}>
            {ACCESS_LABELS[access]}
          </Text>
        ))}
      </View>
      {WHO.map((who) => (
        <View key={who} style={styles.gridRow}>
          <Text maxFontSizeMultiplier={GRID_MAX_FONT_SCALE} style={[styles.gridLabel, { color: colors.text }]}>{WHO_LABELS[who]}</Text>
          {ACCESS.map((access) => {
            const bit = permissionBit(who, access);
            const on = (mode & bit) !== 0;
            return (
              <Pressable
                key={access}
                accessibilityRole="checkbox"
                accessibilityLabel={`${WHO_LABELS[who]} ${ACCESS_LABELS[access].toLowerCase()}`}
                accessibilityState={{ checked: on }}
                onPress={() => onChange(withBit(mode, bit, !on))}
                style={({ pressed }) => [
                  styles.cell,
                  { backgroundColor: on ? colors.accentFill : colors.control },
                  pressed && styles.pressed,
                ]}>
                <Text maxFontSizeMultiplier={GRID_MAX_FONT_SCALE} style={[styles.cellText, { color: on ? colors.onFill : colors.textSecondary }]}>
                  {on ? ACCESS_LETTERS[access] : '-'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: monoFont,
    fontSize: 17,
  },
  grid: {
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gridLabel: {
    width: 72,
    fontSize: 16,
  },
  columnLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 13,
  },
  cell: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: {
    fontFamily: monoFont,
    fontSize: 17,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.6,
  },
});
