import { ThemeProvider } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { restoreAppearance } from '@/appearance/appearance';
import { FavoritesProvider } from '@/favorites/favorites';
import { useNavigationTheme, useTheme } from '@/theme';

// The splash screen stays up until the saved appearance is applied, so a launch in the
// other appearance from the system's does not flash. Restoring never rejects and gives up
// after a short limit, so the splash screen always goes.
SplashScreen.preventAutoHideAsync().catch(() => {});
const restored = restoreAppearance();

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void restored.then(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready) return;
    // After the first frame of the app is drawn, as Expo Router does itself.
    const frame = requestAnimationFrame(() => SplashScreen.hide());
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return ready ? <App /> : null;
}

function App() {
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
