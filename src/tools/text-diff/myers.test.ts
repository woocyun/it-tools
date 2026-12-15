import { diff, type DiffOp } from './myers';

/** Applies the ops to `a`, which must give `b`. */
function apply<T>(a: readonly T[], b: readonly T[], ops: DiffOp[]): T[] {
  const out: T[] = [];
  let i = 0;
  let j = 0;
  for (const op of ops) {
    expect(op.aStart).toBe(i);
    expect(op.bStart).toBe(j);
    if (op.type === 'equal') {
      for (let n = 0; n < op.length; n++) expect(a[i + n]).toBe(b[j + n]);
      out.push(...a.slice(i, i + op.length));
      i += op.length;
      j += op.length;
    } else if (op.type === 'delete') {
      i += op.length;
    } else {
      out.push(...b.slice(j, j + op.length));
      j += op.length;
    }
  }
  expect(i).toBe(a.length);
  expect(j).toBe(b.length);
  return out;
}

/** Length of a longest common subsequence, by dynamic programming. */
function lcsLength<T>(a: readonly T[], b: readonly T[]): number {
  let previous = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const row = [0];
    b.forEach((y, j) => row.push(x === y ? previous[j] + 1 : Math.max(previous[j + 1], row[j])));
    previous = row;
  }
  return previous[b.length];
}

const equalCount = (ops: DiffOp[]) => ops.filter((op) => op.type === 'equal').reduce((sum, op) => sum + op.length, 0);
const chars = (text: string) => Array.from(text);

describe('diff', () => {
  it('is empty for two empty sequences', () => {
    expect(diff([], [])).toEqual([]);
  });

  it('is one equal run for equal sequences', () => {
    expect(diff(['a', 'b'], ['a', 'b'])).toEqual([{ type: 'equal', aStart: 0, bStart: 0, length: 2 }]);
  });

  it('inserts everything into an empty sequence, and deletes everything to empty one', () => {
    expect(diff([], [1, 2, 3])).toEqual([{ type: 'insert', aStart: 0, bStart: 0, length: 3 }]);
    expect(diff([1, 2, 3], [])).toEqual([{ type: 'delete', aStart: 0, bStart: 0, length: 3 }]);
  });

  it('puts deletions before insertions in a change', () => {
    expect(diff(chars('abc'), chars('axc'))).toEqual([
      { type: 'equal', aStart: 0, bStart: 0, length: 1 },
      { type: 'delete', aStart: 1, bStart: 1, length: 1 },
      { type: 'insert', aStart: 2, bStart: 1, length: 1 },
      { type: 'equal', aStart: 2, bStart: 2, length: 1 },
    ]);
  });

  it('finds the shortest edit of the example in Myers’ paper', () => {
    const ops = diff(chars('ABCABBA'), chars('CBABAC'));
    expect(equalCount(ops)).toBe(4);
    expect(apply(chars('ABCABBA'), chars('CBABAC'), ops).join('')).toBe('CBABAC');
  });

  it('works on any sequence whose elements compare with ===', () => {
    const ops = diff([1, 2, 3, 4], [1, 3, 4, 5]);
    expect(apply([1, 2, 3, 4], [1, 3, 4, 5], ops)).toEqual([1, 3, 4, 5]);
    expect(equalCount(ops)).toBe(3);
  });

  it('is minimal on random sequences', () => {
    // A small fixed generator, so failures can be reproduced.
    let seed = 12345;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % limit;
    };
    for (let round = 0; round < 400; round++) {
      const alphabet = 1 + random(6);
      const a = Array.from({ length: random(30) }, () => random(alphabet));
      const b = Array.from({ length: random(30) }, () => random(alphabet));
      const ops = diff(a, b);
      expect(apply(a, b, ops)).toEqual(b);
      expect(equalCount(ops)).toBe(lcsLength(a, b));
    }
  });

  it('handles elements found in only one sequence', () => {
    const a = ['x1', 'a', 'x2', 'b', 'x3', 'c'];
    const b = ['a', 'y1', 'b', 'c', 'y2'];
    const ops = diff(a, b);
    expect(apply(a, b, ops)).toEqual(b);
    expect(equalCount(ops)).toBe(3);
  });

  it('compares ten thousand lines quickly', () => {
    const a = Array.from({ length: 10000 }, (_, i) => `line ${i % 700}`);
    const b = a.map((line, i) => (i % 7 === 0 ? `changed ${i}` : line)).filter((_, i) => i % 11 !== 0);
    const start = Date.now();
    const ops = diff(a, b);
    expect(Date.now() - start).toBeLessThan(2000);
    expect(apply(a, b, ops)).toEqual(b);
  });
});
