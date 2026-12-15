import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

/** A labelled control inside a `Section`, with the control at the end of the row. */
export function OptionRow({ label, children }: { label: string; children: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingLeft: 14,
    paddingRight: 8,
  },
  label: {
    fontSize: 16,
  },
});
