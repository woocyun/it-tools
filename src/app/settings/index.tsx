import Constants from 'expo-constants';
import { Text } from 'react-native';

import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useTheme } from '@/theme';

function Value({ children }: { children: string }) {
  const colors = useTheme();
  return <Text style={{ fontSize: 16, color: colors.textSecondary }}>{children}</Text>;
}

export default function SettingsScreen() {
  return (
    <Screen>
      <Section
        title="About"
        footer="Every tool runs on this device. The app collects no data and makes no network requests.">
        <ListRow title="Version" trailing={<Value>{Constants.expoConfig?.version ?? '—'}</Value>} />
        <ListRow title="Privacy policy" href="/settings/privacy" />
        <ListRow title="Acknowledgments" href="/settings/acknowledgements" />
      </Section>
      <SectionFooter>Light and dark follow the appearance set in the Settings app.</SectionFooter>
    </Screen>
  );
}
