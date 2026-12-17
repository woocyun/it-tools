import Constants from 'expo-constants';
import { Text } from 'react-native';

import { chooseAppearance, useAppearanceChoice } from '@/appearance/appearance';
import type { AppearanceChoice } from '@/appearance/stored';
import { ListRow } from '@/components/list-row';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useTheme } from '@/theme';

const APPEARANCES: readonly { value: AppearanceChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

function Value({ children }: { children: string }) {
  const colors = useTheme();
  return <Text style={{ fontSize: 16, color: colors.textSecondary }}>{children}</Text>;
}

export default function SettingsScreen() {
  const appearance = useAppearanceChoice();
  return (
    <Screen>
      <Section footer="System follows the appearance set in the Settings app.">
        <OptionRow label="Appearance">
          <SegmentedControl
            label="Appearance"
            options={APPEARANCES}
            value={appearance}
            onChange={chooseAppearance}
          />
        </OptionRow>
      </Section>
      <Section
        title="About"
        footer="Every tool runs on this device. The app collects no data and makes no network requests.">
        <ListRow title="Version" trailing={<Value>{Constants.expoConfig?.version ?? '—'}</Value>} />
        <ListRow title="Privacy policy" href="/settings/privacy" />
        <ListRow title="Acknowledgments" href="/settings/acknowledgements" />
      </Section>
    </Screen>
  );
}
