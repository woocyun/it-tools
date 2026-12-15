import { missingNewline, type TextDiff } from './text-diff';

/** One line of one of the texts, as shown. */
export type Cell = {
  /** Line number, from 1. */
  number: number;
  text: string;
  /** The last line, with no line break after it. */
  noNewline: boolean;
  /**
   * For a removed or added line: the line it replaces or was replaced by, to
   * highlight what changed within it.
   */
  partner?: string;
};

export type Row =
  | { kind: 'equal'; left: Cell; right: Cell }
  /** Unified view: a removed or added line. */
  | { kind: 'delete'; left: Cell }
  | { kind: 'insert'; right: Cell }
  /** Side-by-side view: a removed line and the added line beside it. Either can be missing. */
  | { kind: 'change'; left?: Cell; right?: Cell }
  /** Unchanged lines that are hidden. `id` stays the same while the texts do. */
  | { kind: 'fold'; id: number; count: number };

export type Layout = 'unified' | 'split';

/** Unchanged lines shown on each side of a change. */
export const CONTEXT = 3;

/**
 * The rows to show for a diff. Runs of unchanged lines longer than the context
 * around changes are folded, unless their fold's id is in `expanded`.
 */
export function rows(result: TextDiff, layout: Layout, expanded: ReadonlySet<number>): Row[] {
  const { original: a, changed: b, ops } = result;
  const cell = (text: typeof a, index: number, partner?: string): Cell => ({
    number: index + 1,
    text: text.lines[index],
    noNewline: missingNewline(text, index),
    partner,
  });
  const out: Row[] = [];

  ops.forEach((op, index) => {
    if (op.type === 'equal') {
      const first = index === 0;
      const last = index === ops.length - 1;
      const keepStart = first ? 0 : CONTEXT;
      const keepEnd = last ? 0 : CONTEXT;
      const hidden = op.length - keepStart - keepEnd;
      const fold = hidden >= 2 && !expanded.has(op.aStart);
      for (let n = 0; n < op.length; n++) {
        if (fold && n === keepStart) out.push({ kind: 'fold', id: op.aStart, count: hidden });
        if (fold && n >= keepStart && n < keepStart + hidden) continue;
        out.push({ kind: 'equal', left: cell(a, op.aStart + n), right: cell(b, op.bStart + n) });
      }
      return;
    }
    if (op.type === 'insert' && ops[index - 1]?.type === 'delete') return; // Shown with the delete.

    const removed = op.type === 'delete' ? op : null;
    const added = op.type === 'insert' ? op : ops[index + 1]?.type === 'insert' ? ops[index + 1] : null;
    const removedCount = removed?.length ?? 0;
    const addedCount = added?.length ?? 0;
    const paired = Math.min(removedCount, addedCount);
    const left = (n: number) =>
      cell(a, removed!.aStart + n, n < paired ? b.lines[added!.bStart + n] : undefined);
    const right = (n: number) =>
      cell(b, added!.bStart + n, n < paired ? a.lines[removed!.aStart + n] : undefined);

    if (layout === 'unified') {
      for (let n = 0; n < removedCount; n++) out.push({ kind: 'delete', left: left(n) });
      for (let n = 0; n < addedCount; n++) out.push({ kind: 'insert', right: right(n) });
    } else {
      for (let n = 0; n < Math.max(removedCount, addedCount); n++) {
        out.push({
          kind: 'change',
          left: n < removedCount ? left(n) : undefined,
          right: n < addedCount ? right(n) : undefined,
        });
      }
    }
  });
  return out;
}
