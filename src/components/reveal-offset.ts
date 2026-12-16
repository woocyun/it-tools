/** Space kept between a revealed field and the keyboard or the header. */
export const REVEAL_MARGIN = 12;

/**
 * How far to scroll down, in points, so that a field is above the keyboard.
 *
 * `field` is the field's top and bottom edge on screen, `visibleTop` the bottom edge of the
 * header and `keyboardTop` the keyboard's top edge. Returns 0 when the field is already
 * clear of the keyboard. A field too tall to fit between header and keyboard is scrolled
 * only until its top reaches the header, so its start stays in view.
 */
export function revealOffset(
  field: { top: number; bottom: number },
  visibleTop: number,
  keyboardTop: number,
): number {
  const overlap = field.bottom + REVEAL_MARGIN - keyboardTop;
  if (overlap <= 0) return 0;
  const room = field.top - (visibleTop + REVEAL_MARGIN);
  return Math.max(0, Math.min(overlap, room));
}

/**
 * The scroll position that shows the end of the content, without the keyboard: the content
 * height less the scroll view's height, plus the safe area at the bottom (tab bar and home
 * indicator). Never above the start, which sits below the safe area at the top.
 */
export function endOffset(
  contentHeight: number,
  scrollHeight: number,
  safeArea: { top: number; bottom: number },
): number {
  return Math.max(contentHeight - scrollHeight + safeArea.bottom, -safeArea.top);
}
