import { rows } from './rows';
import { diffText, hunks, isIdentical, lineChanges, splitLines, unifiedDiff, type DiffOptions } from './text-diff';

const exact: DiffOptions = { ignoreWhitespace: false, ignoreCase: false };
const lines = (count: number, prefix = 'line') => Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}\n`).join('');

describe('splitLines', () => {
  it('has no lines for empty text', () => {
    expect(splitLines('')).toEqual({ lines: [], endsWithNewline: true });
  });

  it('notes whether the last line ends with a line break', () => {
    expect(splitLines('a\nb')).toEqual({ lines: ['a', 'b'], endsWithNewline: false });
    expect(splitLines('a\nb\n')).toEqual({ lines: ['a', 'b'], endsWithNewline: true });
    expect(splitLines('\n')).toEqual({ lines: [''], endsWithNewline: true });
  });

  it('splits Windows line endings the same way', () => {
    expect(splitLines('a\r\nb\r\n')).toEqual(splitLines('a\nb\n'));
  });
});

describe('diffText', () => {
  it('counts added, removed and unchanged lines', () => {
    const result = diffText('a\nb\nc\n', 'a\nx\nc\nd\n', exact);
    expect(result).toMatchObject({ added: 2, removed: 1, unchanged: 2 });
  });

  it('finds identical texts identical', () => {
    expect(isIdentical(diffText('a\nb', 'a\nb', exact))).toBe(true);
    expect(isIdentical(diffText('', '', exact))).toBe(true);
  });

  it('treats an empty side as all added or all removed', () => {
    expect(diffText('', 'a\nb\n', exact)).toMatchObject({ added: 2, removed: 0, unchanged: 0 });
    expect(diffText('a\nb\n', '', exact)).toMatchObject({ added: 0, removed: 2, unchanged: 0 });
  });

  it('ignores line endings: Windows and Unix texts are the same', () => {
    expect(isIdentical(diffText('a\r\nb\r\n', 'a\nb\n', exact))).toBe(true);
  });

  it('sees a missing line break at the end as a change to the last line', () => {
    expect(diffText('a\nb', 'a\nb\n', exact)).toMatchObject({ added: 1, removed: 1, unchanged: 1 });
  });

  it('can ignore changes in spaces and tabs', () => {
    const options = { ...exact, ignoreWhitespace: true };
    expect(isIdentical(diffText('  if (a  &&\tb) ', 'if (a && b)', options))).toBe(true);
    expect(isIdentical(diffText('if (a && b)', 'if (a&&b)', options))).toBe(false);
    expect(isIdentical(diffText('a b', 'a b', exact))).toBe(true);
    expect(isIdentical(diffText('a  b', 'a b', exact))).toBe(false);
  });

  it('can ignore case', () => {
    expect(isIdentical(diffText('Hello World', 'hello world', { ...exact, ignoreCase: true }))).toBe(true);
    expect(isIdentical(diffText('Hello World', 'hello world', exact))).toBe(false);
  });
});

describe('unifiedDiff', () => {
  it('is empty for identical texts', () => {
    expect(unifiedDiff(diffText('a\n', 'a\n', exact))).toBe('');
  });

  it('writes a hunk with three lines of context, as diff -u does', () => {
    const original = lines(10);
    const changed = original.replace('line 5\n', 'line five\n');
    expect(unifiedDiff(diffText(original, changed, exact))).toBe(
      [
        '--- original',
        '+++ changed',
        '@@ -2,7 +2,7 @@',
        ' line 2',
        ' line 3',
        ' line 4',
        '-line 5',
        '+line five',
        ' line 6',
        ' line 7',
        ' line 8',
        '',
      ].join('\n'),
    );
  });

  it('writes changes far apart as separate hunks, and near ones as one', () => {
    const original = lines(30);
    const far = original.replace('line 3\n', 'x\n').replace('line 20\n', 'y\n');
    expect(hunks(diffText(original, far, exact).ops)).toHaveLength(2);
    const near = original.replace('line 3\n', 'x\n').replace('line 9\n', 'y\n');
    expect(hunks(diffText(original, near, exact).ops)).toHaveLength(1);
  });

  it('writes the ranges of an added file as diff -u does', () => {
    expect(unifiedDiff(diffText('', 'a\nb\n', exact))).toBe('--- original\n+++ changed\n@@ -0,0 +1,2 @@\n+a\n+b\n');
    expect(unifiedDiff(diffText('a\n', '', exact))).toBe('--- original\n+++ changed\n@@ -1 +0,0 @@\n-a\n');
  });

  it('gives the line before an empty range', () => {
    expect(unifiedDiff(diffText('a\nb\n', 'a\nx\nb\n', exact))).toBe(
      '--- original\n+++ changed\n@@ -1,2 +1,3 @@\n a\n+x\n b\n',
    );
  });

  it('marks a last line with no line break', () => {
    expect(unifiedDiff(diffText('a\nb', 'a\nb\n', exact))).toBe(
      '--- original\n+++ changed\n@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+b\n',
    );
    expect(unifiedDiff(diffText('a\nb', 'x\nb', exact))).toBe(
      '--- original\n+++ changed\n@@ -1,2 +1,2 @@\n-a\n+x\n b\n\\ No newline at end of file\n',
    );
  });

  it('writes Windows line endings as plain line breaks', () => {
    expect(unifiedDiff(diffText('a\r\nb\r\n', 'a\r\nc\r\n', exact))).toBe(
      '--- original\n+++ changed\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n',
    );
  });
});

describe('lineChanges', () => {
  it('marks the words that differ', () => {
    expect(lineChanges('the quick fox', 'the slow fox', 'words', exact)).toEqual([
      [
        { text: 'the ', changed: false },
        { text: 'quick', changed: true },
        { text: ' fox', changed: false },
      ],
      [
        { text: 'the ', changed: false },
        { text: 'slow', changed: true },
        { text: ' fox', changed: false },
      ],
    ]);
  });

  it('can mark single characters', () => {
    expect(lineChanges('color', 'colour', 'characters', exact)).toEqual([
      [{ text: 'color', changed: false }],
      [
        { text: 'colo', changed: false },
        { text: 'u', changed: true },
        { text: 'r', changed: false },
      ],
    ]);
  });

  it('keeps words of other scripts whole and punctuation apart', () => {
    const [, right] = lineChanges('größe(1)', 'größe(2)', 'words', exact);
    expect(right).toEqual([
      { text: 'größe(', changed: false },
      { text: '2', changed: true },
      { text: ')', changed: false },
    ]);
  });

  it('follows the options', () => {
    const [left] = lineChanges('A  b', 'a b', 'words', { ignoreWhitespace: true, ignoreCase: true });
    expect(left).toEqual([{ text: 'A  b', changed: false }]);
  });
});

describe('rows', () => {
  const original = lines(20);
  const changed = original.replace('line 10\n', 'line ten\n');
  const result = diffText(original, changed, exact);

  it('folds long runs of unchanged lines, keeping three lines of context', () => {
    const unified = rows(result, 'unified', new Set());
    expect(unified.map((row) => row.kind)).toEqual([
      'fold',
      'equal', 'equal', 'equal',
      'delete', 'insert',
      'equal', 'equal', 'equal',
      'fold',
    ]);
    expect(unified[0]).toEqual({ kind: 'fold', id: 0, count: 6 });
    expect(unified[9]).toEqual({ kind: 'fold', id: 10, count: 7 });
  });

  it('shows a fold’s lines once it is expanded', () => {
    expect(rows(result, 'unified', new Set([0, 10]))).toHaveLength(21);
  });

  it('does not fold a single line', () => {
    const short = diffText(lines(5), lines(5).replace('line 5', 'x'), exact);
    expect(rows(short, 'unified', new Set()).map((row) => row.kind)).toEqual([
      'equal', 'equal', 'equal', 'equal', 'delete', 'insert',
    ]);
  });

  it('numbers lines in both texts and pairs changed lines', () => {
    const unified = rows(diffText('a\nb\nc\n', 'a\nB\nnew\nc\n', exact), 'unified', new Set());
    expect(unified[1]).toEqual({ kind: 'delete', left: { number: 2, text: 'b', noNewline: false, partner: 'B' } });
    expect(unified[2]).toEqual({ kind: 'insert', right: { number: 2, text: 'B', noNewline: false, partner: 'b' } });
    expect(unified[3]).toEqual({ kind: 'insert', right: { number: 3, text: 'new', noNewline: false } });
    expect(unified[4]).toMatchObject({ kind: 'equal', left: { number: 3 }, right: { number: 4 } });
  });

  it('puts removed and added lines side by side in the split view', () => {
    const split = rows(diffText('a\nb\nc\n', 'a\nB\nnew\nc\n', exact), 'split', new Set());
    expect(split.map((row) => row.kind)).toEqual(['equal', 'change', 'change', 'equal']);
    expect(split[1]).toMatchObject({ left: { text: 'b' }, right: { text: 'B' } });
    expect(split[2]).toMatchObject({ left: undefined, right: { text: 'new' } });
  });

  it('marks the last line when it has no line break', () => {
    const unified = rows(diffText('a', 'a\n', exact), 'unified', new Set());
    expect(unified).toEqual([
      { kind: 'delete', left: { number: 1, text: 'a', noNewline: true, partner: 'a' } },
      { kind: 'insert', right: { number: 1, text: 'a', noNewline: false, partner: 'a' } },
    ]);
  });
});
