import { StyleSheet, Switch, Text, View } from 'react-native';

import { useTheme } from '@/theme';

type SwitchRowProps = {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
};

/** An on/off option inside a `Section`. A long label wraps beside the switch. */
export function SwitchRow({ label, value, onChange }: SwitchRowProps) {
  const colors = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accentFill }}
        style={styles.switch}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 8,
  },
  label: {
    flex: 1,
    fontSize: 16,
  },
  switch: {
    // React Native's switch aligns itself to the start of the cross axis by default.
    alignSelf: 'center',
    marginRight: 6,
  },
});
