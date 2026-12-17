import { DarkTheme, DefaultTheme } from 'expo-router';
import { useColorScheme } from 'react-native';

import { darkColors, lightColors, type ThemeColors } from './colors';

export type { ThemeColors } from './colors';
export { darkColors, lightColors } from './colors';

/** Monospaced system font, for values the user reads character by character. */
export const monoFont = 'ui-monospace';

/** Colors for the current appearance: the system's, or the one chosen in Settings. */
export function useTheme(): ThemeColors {
  return useColorScheme() === 'dark' ? darkColors : lightColors;
}

/** Navigation theme (headers, tab bar, screen backgrounds) for the current appearance. */
export function useNavigationTheme() {
  const dark = useColorScheme() === 'dark';
  const colors = dark ? darkColors : lightColors;
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.separator,
    },
  };
}
