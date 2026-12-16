import type { NativeStackNavigationOptions } from 'expo-router';

import { useTheme } from '@/theme';

/**
 * Header options shared by every stack: an opaque header, so content does not show
 * through the title and search bar as it scrolls under them, and a back button
 * without the previous screen's title.
 *
 * The large title's own background stays transparent. With the screen's scroll view
 * found by iOS, an opaque large-title background hides the large title at rest; the
 * screen background behind it is the same color, so it still looks opaque.
 */
export function useHeaderOptions(): NativeStackNavigationOptions {
  const colors = useTheme();
  return {
    headerBackButtonDisplayMode: 'minimal',
    headerStyle: { backgroundColor: colors.background },
    headerLargeStyle: { backgroundColor: 'transparent' },
    headerLargeTitleShadowVisible: false,
  };
}
