import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

type StepperProps = {
  /** Read by VoiceOver, for example "Quantity". */
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
};

/** Adjusts a whole number between `min` and `max`. */
export function Stepper({ label, value, min, max, onChange }: StepperProps) {
  const colors = useTheme();
  const canDecrease = value > min;
  const canIncrease = value < max;
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment' && canIncrease) onChange(value + 1);
        if (event.nativeEvent.actionName === 'decrement' && canDecrease) onChange(value - 1);
      }}
      style={[styles.track, { backgroundColor: colors.control }]}>
      <Pressable
        accessibilityLabel={`Decrease ${label}`}
        disabled={!canDecrease}
        onPress={() => onChange(value - 1)}
        style={[styles.button, !canDecrease && styles.disabled]}>
        <Text style={[styles.sign, { color: colors.text }]}>−</Text>
      </Pressable>
      <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
      <Pressable
        accessibilityLabel={`Increase ${label}`}
        disabled={!canIncrease}
        onPress={() => onChange(value + 1)}
        style={[styles.button, !canIncrease && styles.disabled]}>
        <Text style={[styles.sign, { color: colors.text }]}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 2,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  button: {
    width: 44,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.35,
  },
  sign: {
    fontSize: 20,
  },
  value: {
    minWidth: 32,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
