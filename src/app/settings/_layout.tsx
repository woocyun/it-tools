import { Stack } from 'expo-router';

import { useHeaderOptions } from '@/components/header-options';

export default function SettingsLayout() {
  return (
    <Stack screenOptions={useHeaderOptions()}>
      <Stack.Screen name="index" options={{ title: 'Settings', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="acknowledgements/index" options={{ title: 'Acknowledgements' }} />
      <Stack.Screen name="acknowledgements/[id]" />
    </Stack>
  );
}
