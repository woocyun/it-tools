import { Stack } from 'expo-router';

import { useHeaderOptions } from '@/components/header-options';

export default function ToolsLayout() {
  return (
    <Stack screenOptions={useHeaderOptions()}>
      <Stack.Screen name="index" options={{ title: 'Tools', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="category/[id]" />
      <Stack.Screen name="tool/[id]" />
    </Stack>
  );
}
