import { StyleSheet, Text } from 'react-native';

import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { POLICY } from '@/privacy/policy';
import { useTheme } from '@/theme';

export default function PrivacyScreen() {
  const colors = useTheme();
  return (
    <Screen>
      {POLICY.map(({ title, text }) => (
        <Section key={title} title={title}>
          <Text style={[styles.text, { color: colors.text }]}>{text}</Text>
        </Section>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    lineHeight: 22,
  },
});
