import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme';

import { useStackedOption } from './option-row';

type SegmentedControlProps<T extends string> = {
  /** Read by VoiceOver for the group. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Share the width of the container equally instead of fitting the labels. */
  fullWidth?: boolean;
};

/**
 * Picks one of a few short options.
 *
 * When a label does not fit its segment on one line, the options are listed one under
 * another instead, so no label is cut off or split.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const colors = useTheme();
  const stacked = useStackedOption();
  const { width, fontScale } = useWindowDimensions();
  // Measured again from side by side when the screen width or text size changes.
  const size = `${width}x${fontScale}`;
  const [listedAt, setListedAt] = useState<string | null>(null);
  const listed = listedAt === size;
  const equal = fullWidth || stacked;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.track, listed && styles.listedTrack, equal && styles.fullTrack, { backgroundColor: colors.control }]}>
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
              !listed && equal && styles.equalSegment,
              selected && { backgroundColor: colors.controlSelected },
            ]}>
            <Text
              onTextLayout={(event) => {
                if (!listed && event.nativeEvent.lines.length > 1) setListedAt(size);
              }}
              style={[styles.label, { color: colors.text }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    flexShrink: 1,
    maxWidth: '100%',
    padding: 2,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  listedTrack: {
    flexDirection: 'column',
    width: '100%',
  },
  fullTrack: {
    alignSelf: 'stretch',
  },
  segment: {
    flexShrink: 1,
    minWidth: 60,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
    textAlign: 'center',
  },
});
