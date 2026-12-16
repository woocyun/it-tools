import { Stack } from 'expo-router';

import { useHeaderOptions } from '@/components/header-options';

export default function FavoritesLayout() {
  return (
    <Stack screenOptions={useHeaderOptions()}>
      <Stack.Screen name="index" options={{ title: 'Favorites', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="tool/[id]" />
    </Stack>
  );
}
