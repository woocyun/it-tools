import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { monoFont, useTheme } from '@/theme';

type ValueRowProps = {
  /** Name of the value. Leave out when the value stands alone. */
  label?: string;
  value: string;
  /**
   * `inline` puts the label and value side by side. `stacked` puts the label
   * above the value, for long values such as hashes.
   */
  layout?: 'inline' | 'stacked';
  /** A line under the value, such as what it means. Shown in the stacked layout only. */
  note?: string;
  /** Shows a check mark in place of the copy icon. */
  copied: boolean;
  onCopy: () => void;
};

/** A result value in monospace. Pressing the row copies it. */
export function ValueRow({ label, value, layout = 'inline', note, copied, onCopy }: ValueRowProps) {
  const colors = useTheme();
  const stacked = layout === 'stacked' && label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, value, stacked ? note : undefined].filter(Boolean).join(', ')}
      accessibilityHint="Copies the value"
      onPress={onCopy}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      {stacked ? (
        <View style={styles.stack}>
          <Text style={[styles.stackedLabel, { color: colors.textSecondary }]}>{label}</Text>
          <Text selectable style={[styles.stackedValue, { color: colors.text }]}>
            {value}
          </Text>
          {note ? <Text style={[styles.stackedLabel, { color: colors.textSecondary }]}>{note}</Text> : null}
        </View>
      ) : (
        <>
          {label ? <Text style={[styles.label, { color: colors.text }]}>{label}</Text> : null}
          <Text
            selectable
            style={[styles.value, { color: label ? colors.textSecondary : colors.text }, label ? styles.valueEnd : null]}>
            {value}
          </Text>
        </>
      )}
      <View style={styles.icon}>
        <SymbolView
          name={copied ? 'checkmark' : 'doc.on.doc'}
          size={16}
          tintColor={colors.accent}
          weight="medium"
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
  },
  label: {
    fontSize: 16,
  },
  value: {
    flex: 1,
    fontFamily: monoFont,
    fontSize: 13,
  },
  stack: {
    flex: 1,
    gap: 2,
  },
  stackedLabel: {
    fontSize: 13,
  },
  stackedValue: {
    fontFamily: monoFont,
    fontSize: 13,
  },
  valueEnd: {
    textAlign: 'right',
  },
  icon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
