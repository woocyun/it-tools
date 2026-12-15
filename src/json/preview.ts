/** Enough to look through. Laying out much more text than this holds up the screen. */
const MAX_LINES = 500;
const MAX_LENGTH = 20_000;

/** The start of a text too long to show in full, or the text itself if it is short enough. */
export function preview(text: string): string {
  let start = text;
  if (text.length > MAX_LENGTH) {
    // Do not cut a character that is written as two code units in half.
    const last = text.charCodeAt(MAX_LENGTH - 1);
    start = text.slice(0, last >= 0xd800 && last <= 0xdbff ? MAX_LENGTH - 1 : MAX_LENGTH);
  }
  const lines = start.split('\n');
  return lines.length > MAX_LINES ? lines.slice(0, MAX_LINES).join('\n') : start;
}
