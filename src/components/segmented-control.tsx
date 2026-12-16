import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

type SegmentedControlProps<T extends string> = {
  /** Read by VoiceOver for the group. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Share the width of the container equally instead of fitting the labels. */
  fullWidth?: boolean;
};

/** Picks one of a few short options. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const colors = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.track, { backgroundColor: colors.control }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              fullWidth && styles.equalSegment,
              selected && { backgroundColor: colors.controlSelected },
            ]}>
            <Text style={[styles.label, { color: colors.text }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  segment: {
    minWidth: 60,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  equalSegment: {
    flex: 1,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
  },
});
