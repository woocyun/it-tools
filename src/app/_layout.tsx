import { ThemeProvider } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { StatusBar } from 'expo-status-bar';

import { FavoritesProvider } from '@/favorites/favorites';
import { useNavigationTheme, useTheme } from '@/theme';

export default function RootLayout() {
  const colors = useTheme();
  const navigationTheme = useNavigationTheme();

  return (
    <ThemeProvider value={navigationTheme}>
      <FavoritesProvider>
        <NativeTabs tintColor={colors.accent}>
          <NativeTabs.Trigger name="(tools)">
            <NativeTabs.Trigger.Label>Tools</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon
              sf={{ default: 'square.grid.2x2', selected: 'square.grid.2x2.fill' }}
            />
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="favorites">
            <NativeTabs.Trigger.Label>Favorites</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={{ default: 'star', selected: 'star.fill' }} />
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="settings">
            <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} />
          </NativeTabs.Trigger>
        </NativeTabs>
        <StatusBar style="auto" />
      </FavoritesProvider>
    </ThemeProvider>
  );
}
