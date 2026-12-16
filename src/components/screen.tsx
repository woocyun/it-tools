import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { Keyboard, ScrollView, StyleSheet, TextInput, type ScrollViewInstance } from 'react-native';

import { useTheme } from '@/theme';

import { revealOffset } from './reveal-offset';

/** Time for a tap that focuses a field to be followed by the keyboard and the focus change. */
const AFTER_TAP_MS = 350;

/**
 * Scrolling screen body on the grouped background, clear of the header and tab bar.
 *
 * The scroll view is the screen's root view, so iOS finds it and collapses a large title
 * as it scrolls. While the keyboard is up, the scroll view's bottom inset grows by the
 * keyboard's height, so everything on the screen can still be scrolled to. Dragging down
 * into the keyboard, or tapping outside a control, dismisses it.
 *
 * The field being typed in is scrolled up until all of it is above the keyboard: when the
 * keyboard opens, when another field is tapped, and when the field grows as text is typed.
 * Multiline fields have a maximum height and scroll their own text, so with the whole
 * field in view the caret stays in view as the text grows.
 */
export function Screen({ children }: { children: ReactNode }) {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const scrollView = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function revealFocusedInput() {
    const input = TextInput.State.currentlyFocusedInput();
    const keyboard = Keyboard.metrics();
    if (!input || !keyboard || !scrollView.current) return;
    input.measureInWindow((_x, top, _width, height) => {
      const delta = revealOffset({ top, bottom: top + height }, headerHeight, keyboard.screenY);
      if (delta > 0) scrollView.current?.scrollTo({ y: scrollY.current + delta, animated: true });
    });
  }

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', revealFocusedInput);
    const changed = Keyboard.addListener('keyboardDidChangeFrame', revealFocusedInput);
    return () => {
      shown.remove();
      changed.remove();
      if (tapTimer.current) clearTimeout(tapTimer.current);
    };
  });

  return (
    <ScrollView
      ref={scrollView}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      // The bottom inset only. The scroll position is set above, from the header's height,
      // because the scroll view's own adjustment, when it scrolls, leaves the content
      // under the header.
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      scrollEventThrottle={16}
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      }}
      onContentSizeChange={revealFocusedInput}
      onTouchEnd={() => {
        if (tapTimer.current) clearTimeout(tapTimer.current);
        tapTimer.current = setTimeout(revealFocusedInput, AFTER_TAP_MS);
      }}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 22,
  },
});
