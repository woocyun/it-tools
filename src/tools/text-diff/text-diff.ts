import { diff, type DiffOp } from '@/diff/myers';

export type DiffOptions = {
  /** Treat lines as equal when they differ only in spaces and tabs. */
  ignoreWhitespace: boolean;
  ignoreCase: boolean;
};

export type TextLines = {
  lines: string[];
  /** Whether the text ends with a line break. Empty text counts as ending with one. */
  endsWithNewline: boolean;
};

/**
 * Splits text into lines. A line break is `\n` or Windows' `\r\n`, so the two
 * kinds of line ending compare as equal. A line break at the very end does not
 * start another line.
 */
export function splitLines(text: string): TextLines {
  if (text === '') return { lines: [], endsWithNewline: true };
  const lines = text.split(/\r?\n/);
  const endsWithNewline = lines[lines.length - 1] === '';
  if (endsWithNewline) lines.pop();
  return { lines, endsWithNewline };
}

/** The form of a line that is compared, after the options are applied. */
function normalize(line: string, options: DiffOptions): string {
  let result = options.ignoreWhitespace ? line.replace(/[ \t\f\v]+/g, ' ').trim() : line;
  if (options.ignoreCase) result = result.toLowerCase();
  return result;
}

/** Marks a last line that has no line break after it, so it differs from one that has. */
const NO_NEWLINE = '\u0000';

function keys(text: TextLines, options: DiffOptions): string[] {
  const result = text.lines.map((line) => normalize(line, options));
  if (!text.endsWithNewline && result.length > 0) result[result.length - 1] += NO_NEWLINE;
  return result;
}

export type TextDiff = {
  original: TextLines;
  changed: TextLines;
  ops: DiffOp[];
  added: number;
  removed: number;
  unchanged: number;
};

/** Compares two texts line by line. */
export function diffText(original: string, changed: string, options: DiffOptions): TextDiff {
  const a = splitLines(original);
  const b = splitLines(changed);
  const ops = diff(keys(a, options), keys(b, options));
  const count = (type: DiffOp['type']) =>
    ops.filter((op) => op.type === type).reduce((sum, op) => sum + op.length, 0);
  return { original: a, changed: b, ops, added: count('insert'), removed: count('delete'), unchanged: count('equal') };
}

export function isIdentical(result: TextDiff): boolean {
  return result.added === 0 && result.removed === 0;
}

/** Whether line `index` of the text is its last and has no line break after it. */
export function missingNewline(text: TextLines, index: number): boolean {
  return !text.endsWithNewline && index === text.lines.length - 1;
}

/** "1 line", "3 lines". */
export function lineCount(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'line' : 'lines'}`;
}

// Unified diff

export type Hunk = {
  /** Ops that make up the hunk, with the equal runs at its edges cut to the context. */
  ops: DiffOp[];
  aStart: number;
  aLength: number;
  bStart: number;
  bLength: number;
};

/** Groups the changes into hunks with up to `context` unchanged lines around each change. */
export function hunks(ops: DiffOp[], context = 3): Hunk[] {
  const result: Hunk[] = [];
  let current: DiffOp[] = [];

  const close = () => {
    if (current.length === 0) return;
    const last = current[current.length - 1];
    if (last.type === 'equal' && last.length > context) current[current.length - 1] = { ...last, length: context };
    const first = current[0];
    const aEnd = current.reduce((end, op) => (op.type === 'insert' ? end : op.aStart + op.length), first.aStart);
    const bEnd = current.reduce((end, op) => (op.type === 'delete' ? end : op.bStart + op.length), first.bStart);
    result.push({
      ops: current,
      aStart: first.aStart,
      aLength: Math.max(aEnd, first.aStart) - first.aStart,
      bStart: first.bStart,
      bLength: Math.max(bEnd, first.bStart) - first.bStart,
    });
    current = [];
  };

  ops.forEach((op, index) => {
    if (op.type !== 'equal') {
      if (current.length === 0 && index > 0) {
        const before = ops[index - 1];
        const length = Math.min(before.length, context);
        const skip = before.length - length;
        if (length > 0) current.push({ ...before, aStart: before.aStart + skip, bStart: before.bStart + skip, length });
      }
      current.push(op);
      return;
    }
    if (current.length === 0) return;
    const isLast = index === ops.length - 1;
    if (!isLast && op.length <= 2 * context) {
      current.push(op);
    } else {
      current.push(op);
      close();
    }
  });
  close();
  return result;
}

/** The start and length of a hunk's range, as `diff -u` writes them. */
function range(start: number, length: number): string {
  // An empty range is given by the line before it.
  if (length === 0) return `${start},0`;
  if (length === 1) return `${start + 1}`;
  return `${start + 1},${length}`;
}

/**
 * The difference as a unified diff, the format of `diff -u` and `git diff`, with
 * three lines of context. Empty when the texts are the same.
 */
export function unifiedDiff(result: TextDiff, names = { original: 'original', changed: 'changed' }): string {
  const { original: a, changed: b } = result;
  const out: string[] = [];
  const pushLine = (sign: string, text: TextLines, index: number) => {
    out.push(sign + text.lines[index]);
    if (missingNewline(text, index)) out.push('\\ No newline at end of file');
  };
  for (const hunk of hunks(result.ops)) {
    out.push(`@@ -${range(hunk.aStart, hunk.aLength)} +${range(hunk.bStart, hunk.bLength)} @@`);
    for (const op of hunk.ops) {
      for (let n = 0; n < op.length; n++) {
        if (op.type === 'equal') {
          // When the texts end the same way, the newline marker belongs to both.
          out.push(' ' + b.lines[op.bStart + n]);
          if (missingNewline(b, op.bStart + n)) out.push('\\ No newline at end of file');
        } else if (op.type === 'delete') {
          pushLine('-', a, op.aStart + n);
        } else {
          pushLine('+', b, op.bStart + n);
        }
      }
    }
  }
  if (out.length === 0) return '';
  return [`--- ${names.original}`, `+++ ${names.changed}`, ...out].join('\n') + '\n';
}

// Changes within a line

export type Granularity = 'words' | 'characters';

export type Segment = { text: string; changed: boolean };

/** Words, runs of spaces, and single other characters. */
function tokens(line: string, granularity: Granularity): string[] {
  if (granularity === 'characters') return Array.from(line);
  return line.match(/[\p{L}\p{N}_]+|\s+|[^]/gu) ?? [];
}

/**
 * Marks the parts of two versions of a line that differ, for highlighting. The
 * removed line's segments come first.
 */
export function lineChanges(
  removed: string,
  added: string,
  granularity: Granularity,
  options: DiffOptions,
): [Segment[], Segment[]] {
  const a = tokens(removed, granularity);
  const b = tokens(added, granularity);
  const key = (token: string) => {
    if (options.ignoreWhitespace && /^\s+$/.test(token)) return ' ';
    return options.ignoreCase ? token.toLowerCase() : token;
  };
  const ops = diff(a.map(key), b.map(key));
  const left: Segment[] = [];
  const right: Segment[] = [];
  const push = (segments: Segment[], text: string, changed: boolean) => {
    if (text === '') return;
    const last = segments[segments.length - 1];
    if (last && last.changed === changed) last.text += text;
    else segments.push({ text, changed });
  };
  for (const op of ops) {
    const aText = a.slice(op.aStart, op.aStart + op.length).join('');
    const bText = b.slice(op.bStart, op.bStart + op.length).join('');
    if (op.type === 'equal') {
      push(left, aText, false);
      push(right, bText, false);
    } else if (op.type === 'delete') {
      push(left, aText, true);
    } else {
      push(right, bText, true);
    }
  }
  return [left, right];
}
