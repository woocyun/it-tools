import { Stack } from 'expo-router';

export default function ToolsLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Tools', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="category/[id]" />
      <Stack.Screen name="tool/[id]" />
    </Stack>
  );
}
