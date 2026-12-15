import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { getAcknowledgement, licenceText } from '@/acknowledgements/acknowledgements';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useTheme } from '@/theme';

function Value({ children }: { children: string }) {
  const colors = useTheme();
  return (
    <Text selectable style={[styles.value, { color: colors.textSecondary }]}>
      {children}
    </Text>
  );
}

export default function AcknowledgementScreen() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = getAcknowledgement(id);

  if (!entry) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Acknowledgement' }} />
        <SectionFooter>There is no such entry.</SectionFooter>
      </Screen>
    );
  }

  const text = licenceText(entry);
  return (
    <Screen>
      <Stack.Screen options={{ title: entry.name }} />
      <Section footer={entry.note}>
        {entry.version ? (
          <ListRow title={entry.versionLabel ?? 'Version'} trailing={<Value>{entry.version}</Value>} />
        ) : null}
        <ListRow title="Licence" trailing={<Value>{entry.licence}</Value>} />
        {entry.usedFor ? <ListRow title="Used by" trailing={<Value>{entry.usedFor}</Value>} /> : null}
        {entry.url ? (
          <View style={styles.source}>
            <Text style={[styles.label, { color: colors.text }]}>Source</Text>
            <Text selectable style={[styles.url, { color: colors.textSecondary }]}>
              {entry.url}
            </Text>
          </View>
        ) : null}
      </Section>
      {text ? (
        <Section title="Licence text">
          <Text selectable style={[styles.text, { color: colors.text }]}>
            {text}
          </Text>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  value: {
    flexShrink: 1,
    fontSize: 16,
    textAlign: 'right',
  },
  source: {
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  label: {
    fontSize: 16,
  },
  url: {
    fontSize: 13,
  },
  text: {
    padding: 12,
    fontSize: 13,
    lineHeight: 18,
  },
});
