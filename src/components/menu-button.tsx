import { SymbolView } from 'expo-symbols';
import { ActionSheetIOS, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';

type MenuButtonProps<T extends string> = {
  /** Title of the menu, and read by VoiceOver with the current value. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** Picks one of several options from a menu, where a segmented control would not fit. */
export function MenuButton<T extends string>({ label, options, value, onChange }: MenuButtonProps<T>) {
  const colors = useTheme();
  const current = options.find((option) => option.value === value);

  function open() {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: label,
        options: [...options.map((option) => option.label), 'Cancel'],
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
      style={({ pressed }) => [styles.button, { backgroundColor: colors.control }, pressed && styles.pressed]}>
      <Text style={[styles.value, { color: colors.text }]}>{current?.label ?? value}</Text>
      <SymbolView name="chevron.up.chevron.down" size={13} tintColor={colors.textSecondary} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  pressed: {
    opacity: 0.6,
  },
  value: {
    fontSize: 15,
    fontWeight: '600',
  },
});
