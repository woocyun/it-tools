import { SymbolView } from 'expo-symbols';
import { ActionSheetIOS, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';

import { useStackedOption } from './option-row';

/** Marks the current choice in the menu. */
const CURRENT = '✓ ';

type MenuButtonProps<T extends string> = {
  /** Title of the menu, and read by VoiceOver with the current value. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/**
 * Picks one of several options from a menu, where a segmented control would not fit.
 *
 * The menu is an action sheet: React Native and the installed Expo packages have no
 * pull-down menu for a button in the content. The current choice is marked with a check.
 */
export function MenuButton<T extends string>({ label, options, value, onChange }: MenuButtonProps<T>) {
  const colors = useTheme();
  const stacked = useStackedOption();
  const current = options.find((option) => option.value === value);

  function open() {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: label,
        options: [...options.map((option) => menuLabel(option.label, option.value === value)), 'Cancel'],
        cancelButtonIndex: options.length,
      },
      (index) => {
        const picked = options[index];
        if (picked) onChange(picked.value);
      },
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${current?.label ?? value}`}
      accessibilityHint="Opens the choices"
      onPress={open}
      style={({ pressed }) => [
        styles.button,
        stacked && styles.stacked,
        { backgroundColor: colors.control },
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.value, { color: colors.text }]}>{current?.label ?? value}</Text>
      <SymbolView name="chevron.up.chevron.down" size={13} tintColor={colors.textSecondary} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    flexShrink: 1,
    maxWidth: '100%',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  pressed: {
    opacity: 0.6,
  },
  stacked: {
    justifyContent: 'space-between',
  },
  value: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
  },
});

/** An option's label in the menu, marked when it is the current choice. */
export function menuLabel(label: string, current: boolean): string {
  return current ? CURRENT + label : label;
}
