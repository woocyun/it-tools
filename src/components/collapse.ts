/** Roughly how many characters of a result fit on one line of a small phone at the default text size. */
export const CHARACTERS_PER_ROW = 34;
/** Rows shown of a collapsed text. */
const COLLAPSED_ROWS = 12;
/** A text of up to this many rows is shown whole, so that expanding always brings a good part more. */
const WHOLE_ROWS = 18;

/**
 * The first dozen or so rows of a long text, counting how lines wrap on a small phone, or the text itself if it is
 * not much longer than that. Larger text fits fewer characters on a row.
 */
export function collapse(text: string, charactersPerRow = CHARACTERS_PER_ROW): string {
  let rows = 0;
  let start = 0;
  let cut = text.length;
  while (start <= text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline;
    const lineRows = Math.max(1, Math.ceil((end - start) / charactersPerRow));
    if (rows < COLLAPSED_ROWS && rows + lineRows >= COLLAPSED_ROWS) {
      cut = Math.min(end, start + (COLLAPSED_ROWS - rows) * charactersPerRow);
    }
    rows += lineRows;
    if (rows > WHOLE_ROWS) return withoutEmptyEnd(text.slice(0, wholeCharacter(text, cut)));
    if (newline === -1) break;
    start = newline + 1;
  }
  return text;
}

/** Moves a cut back by one if it would split a character that is written as two code units. */
function wholeCharacter(text: string, cut: number): number {
  const last = text.charCodeAt(cut - 1);
  return cut < text.length && last >= 0xd800 && last <= 0xdbff ? cut - 1 : cut;
}

/** Drops the empty lines a cut can end with, which would show as blank rows above "Show more". */
function withoutEmptyEnd(start: string): string {
  const trimmed = start.replace(/[\r\n]+$/, '');
  return trimmed === '' ? start : trimmed;
}
