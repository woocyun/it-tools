import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export default function ToolsLayout() {
  const colors = useTheme();
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen
        name="index"
        options={{
          title: 'Tools',
          headerLargeTitleEnabled: true,
          // Opaque, so the list does not show through the title and search bar as it
          // scrolls under them.
          headerStyle: { backgroundColor: colors.background },
          headerLargeStyle: { backgroundColor: colors.background },
          headerLargeTitleShadowVisible: false,
        }}
      />
      <Stack.Screen name="category/[id]" />
      <Stack.Screen name="tool/[id]" />
    </Stack>
  );
}
