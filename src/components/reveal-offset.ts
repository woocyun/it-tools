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
