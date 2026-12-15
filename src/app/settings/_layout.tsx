import { Stack } from 'expo-router';

export default function SettingsLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Settings', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="acknowledgements/index" options={{ title: 'Acknowledgements' }} />
      <Stack.Screen name="acknowledgements/[id]" />
    </Stack>
  );
}
