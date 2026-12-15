import { StyleSheet, Switch } from 'react-native';

import { useTheme } from '@/theme';

import { OptionRow } from './option-row';

type SwitchRowProps = {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
};

/** An on/off option inside a `Section`. */
export function SwitchRow({ label, value, onChange }: SwitchRowProps) {
  const colors = useTheme();
  return (
    <OptionRow label={label}>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accentFill }}
        style={styles.switch}
      />
    </OptionRow>
  );
}

const styles = StyleSheet.create({
  switch: {
    // React Native's switch aligns itself to the start of the cross axis by default.
    alignSelf: 'center',
    marginRight: 6,
  },
});
