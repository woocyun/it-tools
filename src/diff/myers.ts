/**
 * A minimal diff of two sequences, by Eugene Myers' O(ND) algorithm in its
 * linear-space form ("An O(ND) Difference Algorithm and Its Variations", 1986).
 *
 * Elements are compared with `===`, so sequences of strings or numbers work as
 * they are. To compare objects, map each one to a string or number key first.
 */

export type DiffOp = {
  type: 'equal' | 'delete' | 'insert';
  /** Index in `a` where the run starts. For an insert, where it goes in `a`. */
  aStart: number;
  /** Index in `b` where the run starts. For a delete, where it goes in `b`. */
  bStart: number;
  length: number;
};

/**
 * The shortest edit that turns `a` into `b`, as runs of equal, deleted and
 * inserted elements in order. Between two equal runs, deletions come before
 * insertions. Equal sequences give one equal run, or none when both are empty.
 */
export function diff<T>(a: readonly T[], b: readonly T[]): DiffOp[] {
  // Number the distinct elements, so the inner loop compares integers.
  const ids = new Map<T, number>();
  const idsOf = (sequence: readonly T[]) =>
    Int32Array.from(sequence, (element) => {
      let id = ids.get(element);
      if (id === undefined) {
        id = ids.size;
        ids.set(element, id);
      }
      return id;
    });
  const aIds = idsOf(a);
  const bIds = idsOf(b);

  // An element missing from the other sequence can never be matched, so it is
  // left out of the search. This keeps the cost down when many lines are new,
  // and does not change the length of the result.
  const inA = new Uint8Array(ids.size);
  const inB = new Uint8Array(ids.size);
  aIds.forEach((id) => (inA[id] = 1));
  bIds.forEach((id) => (inB[id] = 1));
  const aKept = keptIndexes(aIds, inB);
  const bKept = keptIndexes(bIds, inA);
  const aSearch = Int32Array.from(aKept, (index) => aIds[index]);
  const bSearch = Int32Array.from(bKept, (index) => bIds[index]);

  const matched = matches(aSearch, bSearch);
  const pairs: [number, number][] = matched.map(([i, j]) => [aKept[i], bKept[j]]);
  return opsFromMatches(pairs, a.length, b.length);
}

function keptIndexes(ids: Int32Array, inOther: Uint8Array): Int32Array {
  const kept: number[] = [];
  ids.forEach((id, index) => {
    if (inOther[id]) kept.push(index);
  });
  return Int32Array.from(kept);
}

/** Pairs of matching indexes in a longest common subsequence, in order. */
function matches(a: Int32Array, b: Int32Array): [number, number][] {
  const found: [number, number][] = [];
  const size = a.length + b.length + 2;
  const forward = new Int32Array(2 * size + 1);
  const backward = new Int32Array(2 * size + 1);

  // Ranges still to compare: [aLo, aHi, bLo, bHi]. A stack rather than recursion,
  // so long inputs cannot overflow the call stack.
  const stack: number[][] = [[0, a.length, 0, b.length]];
  while (stack.length > 0) {
    let [aLo, aHi, bLo, bHi] = stack.pop()!;

    // Common start and end.
    while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) {
      found.push([aLo, bLo]);
      aLo++;
      bLo++;
    }
    while (aLo < aHi && bLo < bHi && a[aHi - 1] === b[bHi - 1]) {
      aHi--;
      bHi--;
      found.push([aHi, bHi]);
    }
    if (aLo === aHi || bLo === bHi) continue;

    const [x0, y0, x1, y1] = middleSnake(a, aLo, aHi, b, bLo, bHi, forward, backward, size);
    for (let x = x0, y = y0; x < x1; x++, y++) found.push([aLo + x, bLo + y]);
    stack.push([aLo, aLo + x0, bLo, bLo + y0]);
    stack.push([aLo + x1, aHi, bLo + y1, bHi]);
  }
  return found.sort((p, q) => p[0] - q[0]);
}

/**
 * The middle snake of the shortest edit of a[aLo, aHi) into b[bLo, bHi): the run
 * of matches that the forward and backward searches meet on, as offsets from
 * the start of the ranges. Both ranges are non-empty and differ at both ends.
 */
function middleSnake(
  a: Int32Array,
  aLo: number,
  aHi: number,
  b: Int32Array,
  bLo: number,
  bHi: number,
  forward: Int32Array,
  backward: Int32Array,
  offset: number,
): [number, number, number, number] {
  const n = aHi - aLo;
  const m = bHi - bLo;
  const delta = n - m;
  const odd = (delta & 1) === 1;
  // forward[offset + k]: the furthest x reached on diagonal k = x - y.
  // backward[offset + c]: the same, counted from the ends, on diagonal c.
  forward[offset + 1] = 0;
  backward[offset + 1] = 0;
  const maxD = Math.ceil((n + m) / 2);

  for (let d = 0; d <= maxD; d++) {
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && forward[offset + k - 1] < forward[offset + k + 1])
          ? forward[offset + k + 1]
          : forward[offset + k - 1] + 1;
      let y = x - k;
      const startX = x;
      const startY = y;
      while (x < n && y < m && a[aLo + x] === b[bLo + y]) {
        x++;
        y++;
      }
      forward[offset + k] = x;
      const c = delta - k;
      if (odd && c >= -(d - 1) && c <= d - 1 && x + backward[offset + c] >= n) {
        return [startX, startY, x, y];
      }
    }

    for (let c = -d; c <= d; c += 2) {
      let x =
        c === -d || (c !== d && backward[offset + c - 1] < backward[offset + c + 1])
          ? backward[offset + c + 1]
          : backward[offset + c - 1] + 1;
      let y = x - c;
      const startX = x;
      const startY = y;
      while (x < n && y < m && a[aHi - 1 - x] === b[bHi - 1 - y]) {
        x++;
        y++;
      }
      backward[offset + c] = x;
      const k = delta - c;
      if (!odd && k >= -d && k <= d && x + forward[offset + k] >= n) {
        return [n - x, m - y, n - startX, m - startY];
      }
    }
  }
  // Not reached: the searches always meet by step ceil((n + m) / 2).
  throw new Error('diff: the searches did not meet');
}

function opsFromMatches(pairs: [number, number][], aLength: number, bLength: number): DiffOp[] {
  const ops: DiffOp[] = [];
  const push = (type: DiffOp['type'], aStart: number, bStart: number, length: number) => {
    if (length === 0) return;
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.length += length;
    else ops.push({ type, aStart, bStart, length });
  };
  let i = 0;
  let j = 0;
  for (const [ai, bj] of [...pairs, [aLength, bLength] as [number, number]]) {
    push('delete', i, j, ai - i);
    push('insert', ai, j, bj - j);
    if (ai < aLength) push('equal', ai, bj, 1);
    i = ai + 1;
    j = bj + 1;
  }
  return ops;
}
