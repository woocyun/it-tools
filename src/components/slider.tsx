import NativeSlider from '@react-native-community/slider';
import { StyleSheet } from 'react-native';

import { useTheme } from '@/theme';

type SliderProps = {
  /** Read by VoiceOver, for example "Length". */
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
};

/** Picks a whole number between `min` and `max` by dragging. Fills the row it is in. */
export function Slider({ label, value, min, max, onChange }: SliderProps) {
  const colors = useTheme();
  return (
    <NativeSlider
      accessibilityLabel={label}
      value={value}
      minimumValue={min}
      maximumValue={max}
      step={1}
      tapToSeek
      onValueChange={onChange}
      minimumTrackTintColor={colors.accentFill}
      maximumTrackTintColor={colors.control}
      style={styles.slider}
    />
  );
}

const styles = StyleSheet.create({
  slider: {
    height: 40,
    marginHorizontal: 14,
    marginBottom: 8,
  },
});
