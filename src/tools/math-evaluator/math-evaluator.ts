import type { LinesResult } from '@/math/evaluate';
import { formatValue } from '@/math/value';

/** How many past calculations the screen keeps. */
export const HISTORY_LIMIT = 6;

export type HistoryEntry = {
  /** The text as typed, to put back in the field. */
  expression: string;
  /** The result as shown. */
  result: string;
};

/** Puts an entry first, dropping an older copy of the same text and the oldest entries past the limit. */
export function addToHistory(history: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const rest = history.filter((item) => item.expression !== entry.expression);
  return [entry, ...rest].slice(0, HISTORY_LIMIT);
}

/** Where a problem is, as "Column 4" or, when there are several lines, "Line 2, column 4". */
export function place(result: { line: number; column: number }, multiline: boolean): string {
  return multiline ? `Line ${result.line}, column ${result.column}` : `Column ${result.column}`;
}

export type Status =
  | { kind: 'none' }
  | { kind: 'incomplete'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'value'; label: string; shown: string; full: string; rounded: boolean };

/** What the screen says about the evaluated text. */
export function describeResult(result: LinesResult, multiline: boolean): Status {
  switch (result.kind) {
    case 'empty':
      return { kind: 'none' };
    case 'incomplete':
      return { kind: 'incomplete', message: `Incomplete. ${place(result, multiline)}: ${result.message}.` };
    case 'error':
      return { kind: 'error', message: `${place(result, multiline)}: ${result.message}.` };
    case 'value': {
      const { shown, full } = formatValue(result.value);
      return { kind: 'value', label: result.name ?? 'Result', shown, full, rounded: shown !== full };
    }
  }
}

/** Inserts `text` in place of the selection, returning the new text and where the cursor goes. */
export function insertAt(
  value: string,
  selection: { start: number; end: number },
  text: string,
): { value: string; cursor: number } {
  const start = Math.max(0, Math.min(selection.start, value.length));
  const end = Math.max(start, Math.min(selection.end, value.length));
  return { value: value.slice(0, start) + text + value.slice(end), cursor: start + text.length };
}
