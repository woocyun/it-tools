import { useWindowDimensions } from 'react-native';

/**
 * The text scale from which side-by-side controls are stacked: the first of the larger
 * accessibility sizes (about 1.65). Below it, `extra-extra-extra-large` is about 1.35.
 */
export const LARGE_TEXT_SCALE = 1.6;

/** Whether the text size is one of the larger accessibility sizes. */
export function isLargeText(fontScale: number): boolean {
  return fontScale >= LARGE_TEXT_SCALE;
}

/** `isLargeText` for the current text size, updated when it changes. */
export function useLargeText(): boolean {
  return isLargeText(useWindowDimensions().fontScale);
}
