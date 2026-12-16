import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

import { useLargeText } from './large-text';

/** Set by `ButtonRow` while its buttons are stacked. */
const StackedContext = createContext(false);

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
};

export function Button({ title, onPress, variant = 'primary', disabled }: ButtonProps) {
  const colors = useTheme();
  const stacked = useContext(StackedContext);
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        stacked ? styles.stacked : styles.shared,
        { backgroundColor: primary ? colors.accentFill : colors.control },
        (pressed || disabled) && styles.dimmed,
      ]}>
      <Text style={[styles.title, { color: primary ? colors.onFill : colors.accent }]}>{title}</Text>
    </Pressable>
  );
}

/**
 * Buttons side by side, sharing the width equally. At the larger accessibility text
 * sizes they are stacked instead, each the full width, so their titles are not split.
 */
export function ButtonRow({ children }: { children: ReactNode }) {
  const stacked = useLargeText();
  return (
    <StackedContext.Provider value={stacked}>
      <View style={stacked ? styles.column : styles.row}>{children}</View>
    </StackedContext.Provider>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shared: {
    flex: 1,
  },
  stacked: {
    alignSelf: 'stretch',
  },
  dimmed: {
    opacity: 0.6,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  column: {
    gap: 12,
  },
});
