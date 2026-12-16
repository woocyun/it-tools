import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { Keyboard, ScrollView, StyleSheet, TextInput, type ScrollViewInstance } from 'react-native';
import { SafeAreaListener } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import { endOffset, revealOffset } from './reveal-offset';

/** Time for a tap that focuses a field to be followed by the keyboard and the focus change. */
const AFTER_TAP_MS = 350;

/**
 * Scrolling screen body on the grouped background, clear of the header and tab bar.
 *
 * The scroll view is the screen's first view, so iOS finds it and collapses a large title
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
  const scrollHeight = useRef(0);
  const contentHeight = useRef(0);
  const safeArea = useRef({ top: 0, bottom: 0 });
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set when a touch scrolls the page, so that lifting the finger after a drag is not taken for a tap.
  const dragged = useRef(false);

  function revealFocusedInput() {
    const input = TextInput.State.currentlyFocusedInput();
    const keyboard = Keyboard.metrics();
    if (!input || !keyboard || !scrollView.current) return;
    input.measureInWindow((_x, top, _width, height) => {
      const delta = revealOffset({ top, bottom: top + height }, headerHeight, keyboard.screenY);
      if (delta > 0) scrollView.current?.scrollTo({ y: scrollY.current + delta, animated: true });
    });
  }

  // Without the keyboard's inset, a position near the end can be past the end.
  function returnFromPastEnd() {
    const end = endOffset(contentHeight.current, scrollHeight.current, safeArea.current);
    if (scrollY.current > end + 1) scrollView.current?.scrollTo({ y: end, animated: true });
  }

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', revealFocusedInput);
    const changed = Keyboard.addListener('keyboardDidChangeFrame', revealFocusedInput);
    const hidden = Keyboard.addListener('keyboardDidHide', returnFromPastEnd);
    return () => {
      shown.remove();
      changed.remove();
      hidden.remove();
      if (tapTimer.current) clearTimeout(tapTimer.current);
    };
  });

  return (
    <>
      <ScrollView
        ref={scrollView}
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        // Adds the keyboard's height to the bottom inset. When the keyboard opens or
        // closes, the scroll view also re-applies its scroll position, clamped to limits
        // that leave out the header's inset: at the top of a screen with a large title,
        // that moved the content under the header. `scrollToOverflowEnabled` turns that
        // clamping off; the scrolling above and in `returnFromPastEnd` stays in range.
        automaticallyAdjustKeyboardInsets
        scrollToOverflowEnabled
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={16}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event) => {
          scrollHeight.current = event.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_width, height) => {
          contentHeight.current = height;
          revealFocusedInput();
        }}
        onTouchStart={() => {
          dragged.current = false;
        }}
        onScrollBeginDrag={() => {
          dragged.current = true;
        }}
        onTouchEnd={() => {
          if (tapTimer.current) clearTimeout(tapTimer.current);
          // After a drag the page stays where it was scrolled to, even if that hides the field.
          if (dragged.current) return;
          tapTimer.current = setTimeout(revealFocusedInput, AFTER_TAP_MS);
        }}>
        {children}
      </ScrollView>
      {/* After the scroll view, which has to come first for iOS to find it. Reports the
          screen's safe area: the header and tab bar the content scrolls under. */}
      <SafeAreaListener
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        onChange={({ insets }) => {
          safeArea.current = insets;
        }}
      />
    </>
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
