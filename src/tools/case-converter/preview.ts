/** Enough to recognise a result. Sixteen rows of a long text would bury the list and hold up the screen. */
const MAX_LINES = 4;
const MAX_LENGTH = 240;

/** The start of a result too long to show in full, ending in an ellipsis, or the result itself if it is short. */
export function preview(text: string): string {
  let start = text;
  if (text.length > MAX_LENGTH) {
    // Do not cut a character that is written as two code units in half.
    const last = text.charCodeAt(MAX_LENGTH - 1);
    start = text.slice(0, last >= 0xd800 && last <= 0xdbff ? MAX_LENGTH - 1 : MAX_LENGTH);
  }
  const lines = start.split('\n');
  if (lines.length > MAX_LINES) start = lines.slice(0, MAX_LINES).join('\n');
  return start === text ? text : `${start}…`;
}
