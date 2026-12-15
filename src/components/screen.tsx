import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';

import { useTheme } from '@/theme';

/**
 * Scrolling screen body on the grouped background, clear of the header and tab bar.
 *
 * While the keyboard is up the scroll area ends at the keyboard's top edge, so
 * everything on the screen can still be scrolled into view. Dragging down into the
 * keyboard, or tapping outside a control, dismisses it.
 */
export function Screen({ children }: { children: ReactNode }) {
  const colors = useTheme();
  return (
    // The scroll view's own `automaticallyAdjustKeyboardInsets` is not used: it clamps
    // the scroll position without counting the header inset, which makes the content
    // jump under the header when the keyboard opens and leaves it there when it closes.
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  // Not clipped, so the content carries on behind the keyboard instead of being cut
  // off at its top edge, which shows while the keyboard is dragged down.
  scroll: {
    overflow: 'visible',
  },
  // Out of the layout flow, because a scroll view that is not clipped passes its own
  // height down as a limit. Text taller than that would be measured too short, and the
  // end of it could not be scrolled to.
  content: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 22,
  },
});
