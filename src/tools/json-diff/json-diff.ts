import { diff as sequenceDiff } from '@/diff/myers';
import { parseJson, type JsonNode } from '@/json/parse';
import { printJson } from '@/json/print';

/**
 * Deeper documents are refused: comparing walks the tree with recursion, and
 * the call stack only holds so many levels.
 */
export const MAX_DEPTH = 500;

/** A JSON value read for comparison, with its source kept for printing it again exactly. */
export type Value =
  | {
      kind: 'object';
      /** Member names with their escapes read, in order. A repeated name keeps its first place and its last value. */
      names: string[];
      members: Map<string, Value>;
      source: JsonNode;
      /** Equal for values that hold the same data, however they are written. */
      key: string;
    }
  | { kind: 'array'; items: Value[]; source: JsonNode; key: string }
  | { kind: 'primitive'; source: string; key: string };

export type ArrayMode = 'position' | 'content';

export type DiffNode =
  | { kind: 'same'; value: Value }
  | { kind: 'added'; value: Value }
  | { kind: 'removed'; value: Value }
  | { kind: 'replaced'; from: Value; to: Value }
  | { kind: 'object'; members: { name: string; node: DiffNode }[] }
  | {
      kind: 'array';
      /** In the order a patch applies them. `index` is in the first document for a removed item, else in the second. */
      items: { index: number; node: DiffNode }[];
    };

export type PathSegment = string | number;

export type Change =
  | { type: 'added'; path: PathSegment[]; value: Value }
  | { type: 'removed'; path: PathSegment[]; value: Value }
  | { type: 'changed'; path: PathSegment[]; from: Value; to: Value };

export type PatchOperation =
  | { op: 'add' | 'replace'; path: string; value: Value }
  | { op: 'remove'; path: string };

export type JsonDiff = {
  root: DiffNode;
  changes: Change[];
  patch: PatchOperation[];
  added: number;
  removed: number;
  changed: number;
};

export type Side =
  /** `value` is null when the text is empty or only whitespace. */
  { ok: true; value: Value | null } | { ok: false; message: string };

/** Reads one of the two documents, with an error message that says where it goes wrong. */
export function readSide(text: string): Side {
  const parsed = parseJson(text);
  if (!parsed.ok) {
    const { line, column, message } = parsed.error;
    return { ok: false, message: `Line ${line}, column ${column}: ${message}` };
  }
  if (parsed.node === null) return { ok: true, value: null };
  if (depth(parsed.node) > MAX_DEPTH) {
    return { ok: false, message: `This JSON is nested more than ${MAX_DEPTH} levels deep, too deep to compare.` };
  }
  return { ok: true, value: toValue(parsed.node) };
}

/** The depth of the deepest array or object, counting the outermost as 1. Walks without recursion. */
export function depth(root: JsonNode): number {
  let deepest = 0;
  const stack: [JsonNode, number][] = [[root, 1]];
  while (stack.length > 0) {
    const [node, level] = stack.pop()!;
    if (typeof node === 'string') continue;
    deepest = Math.max(deepest, level);
    for (const child of node.values) stack.push([child, level + 1]);
  }
  return deepest;
}

/** Reads a parsed document for comparison. It must be no deeper than `MAX_DEPTH`. */
export function toValue(node: JsonNode): Value {
  if (typeof node === 'string') return { kind: 'primitive', source: node, key: primitiveKey(node) };
  if (node.type === 'array') {
    const items = node.values.map(toValue);
    return { kind: 'array', items, source: node, key: `[${items.map((item) => item.key).join(',')}]` };
  }
  const members = new Map<string, Value>();
  node.keys.forEach((source, index) => members.set(stringValue(source), toValue(node.values[index])));
  const names = [...members.keys()];
  const sorted = [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const key = `{${sorted.map((name) => `${JSON.stringify(name)}:${members.get(name)!.key}`).join(',')}}`;
  return { kind: 'object', names, members, source: node, key };
}

/** The string that the source text of a JSON string stands for, with its escapes read. */
function stringValue(source: string): string {
  return source.includes('\\') ? (JSON.parse(source) as string) : source.slice(1, -1);
}

function primitiveKey(source: string): string {
  if (source.startsWith('"')) return JSON.stringify(stringValue(source));
  if (source === 'true' || source === 'false' || source === 'null') return source;
  return numberKey(source);
}

const NUMBER_PARTS = /^(-?)([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/;

/**
 * The same text for numbers of the same value, exactly, however many digits
 * they have: `1`, `1.0`, `10e-1` and `0.1E1` all give `1e0`, and `-0` gives `0`.
 */
export function numberKey(source: string): string {
  const [, sign, whole, fraction = '', exponent = '0'] = NUMBER_PARTS.exec(source)!;
  let digits = (whole + fraction).replace(/^0+/, '');
  if (digits === '') return '0';
  let power = BigInt(exponent) - BigInt(fraction.length);
  const trimmed = digits.replace(/0+$/, '');
  power += BigInt(digits.length - trimmed.length);
  digits = trimmed;
  return `${sign}${digits}e${power}`;
}

/** Compares two documents as data. */
export function diffJson(a: Value, b: Value, arrays: ArrayMode): JsonDiff {
  const root = compare(a, b, arrays);
  const changes: Change[] = [];
  const patch: PatchOperation[] = [];
  collect(root, [], '', changes, patch);
  let added = 0;
  let removed = 0;
  for (const change of changes) {
    if (change.type === 'added') added++;
    else if (change.type === 'removed') removed++;
  }
  return { root, changes, patch, added, removed, changed: changes.length - added - removed };
}

function compare(a: Value, b: Value, arrays: ArrayMode): DiffNode {
  if (a.key === b.key) return { kind: 'same', value: b };
  if (a.kind === 'object' && b.kind === 'object') {
    const members: { name: string; node: DiffNode }[] = [];
    for (const name of a.names) {
      const before = a.members.get(name)!;
      const after = b.members.get(name);
      members.push({ name, node: after ? compare(before, after, arrays) : { kind: 'removed', value: before } });
    }
    for (const name of b.names) {
      if (!a.members.has(name)) members.push({ name, node: { kind: 'added', value: b.members.get(name)! } });
    }
    return { kind: 'object', members };
  }
  if (a.kind === 'array' && b.kind === 'array') {
    return { kind: 'array', items: arrays === 'content' ? byContent(a.items, b.items, arrays) : byPosition(a.items, b.items, 0, 0, arrays) };
  }
  return { kind: 'replaced', from: a, to: b };
}

/**
 * Pairs items at the same place, then removes the first list's extra items or
 * adds the second's. `aStart` and `bStart` number the items as in the whole arrays.
 */
function byPosition(
  a: readonly Value[],
  b: readonly Value[],
  aStart: number,
  bStart: number,
  arrays: ArrayMode,
): { index: number; node: DiffNode }[] {
  const items: { index: number; node: DiffNode }[] = [];
  const paired = Math.min(a.length, b.length);
  for (let i = 0; i < paired; i++) items.push({ index: bStart + i, node: compare(a[i], b[i], arrays) });
  for (let i = paired; i < a.length; i++) items.push({ index: aStart + i, node: { kind: 'removed', value: a[i] } });
  for (let i = paired; i < b.length; i++) items.push({ index: bStart + i, node: { kind: 'added', value: b[i] } });
  return items;
}

/**
 * Keeps the longest run of equal items in order. Between kept items, removed
 * and added items are paired by position, so an item that was edited shows its
 * changes rather than being removed and added whole.
 */
function byContent(a: readonly Value[], b: readonly Value[], arrays: ArrayMode): { index: number; node: DiffNode }[] {
  const ops = sequenceDiff(
    a.map((item) => item.key),
    b.map((item) => item.key),
  );
  const items: { index: number; node: DiffNode }[] = [];
  // Myers puts a run's deletions before its insertions, so a replaced block is a delete then an insert.
  for (let n = 0; n < ops.length; n++) {
    const op = ops[n];
    if (op.type === 'equal') {
      for (let i = 0; i < op.length; i++) items.push({ index: op.bStart + i, node: { kind: 'same', value: b[op.bStart + i] } });
      continue;
    }
    const removed = op.type === 'delete' ? op : null;
    const next = ops[n + 1];
    const inserted = op.type === 'insert' ? op : next?.type === 'insert' ? next : null;
    if (removed && inserted) n++;
    const aStart = removed ? removed.aStart : op.aStart;
    const bStart = inserted ? inserted.bStart : op.bStart;
    items.push(
      ...byPosition(
        a.slice(aStart, aStart + (removed?.length ?? 0)),
        b.slice(bStart, bStart + (inserted?.length ?? 0)),
        aStart,
        bStart,
        arrays,
      ),
    );
  }
  return items;
}

/** Lists the changes in `node`, and the patch operations that make them, in order. */
function collect(node: DiffNode, path: PathSegment[], pointer: string, changes: Change[], patch: PatchOperation[]) {
  switch (node.kind) {
    case 'same':
      return;
    case 'added':
      changes.push({ type: 'added', path, value: node.value });
      patch.push({ op: 'add', path: pointer, value: node.value });
      return;
    case 'removed':
      changes.push({ type: 'removed', path, value: node.value });
      patch.push({ op: 'remove', path: pointer });
      return;
    case 'replaced':
      changes.push({ type: 'changed', path, from: node.from, to: node.to });
      patch.push({ op: 'replace', path: pointer, value: node.to });
      return;
    case 'object':
      for (const { name, node: member } of node.members) {
        collect(member, [...path, name], `${pointer}/${escapePointer(name)}`, changes, patch);
      }
      return;
    case 'array': {
      // Where the item is in the array as the patch has left it so far: every
      // item before it already matches the second document.
      let position = 0;
      for (const { index, node: item } of node.items) {
        collect(item, [...path, index], `${pointer}/${position}`, changes, patch);
        if (item.kind !== 'removed') position++;
      }
    }
  }
}

/** A member name as a JSON Pointer (RFC 6901) reference token. */
function escapePointer(name: string): string {
  return name.replace(/~/g, '~0').replace(/\//g, '~1');
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** A path as JavaScript would write it, such as `users[2].email` or `["first name"]`. Empty for the whole document. */
export function formatPath(path: readonly PathSegment[]): string {
  let text = '';
  for (const segment of path) {
    if (typeof segment === 'number') text += `[${segment}]`;
    else if (IDENTIFIER.test(segment)) text += text === '' ? segment : `.${segment}`;
    else text += `[${JSON.stringify(segment)}]`;
  }
  return text;
}

/** A value on one line, exactly as written apart from whitespace. */
export function valueText(value: Value): string {
  return value.kind === 'primitive' ? value.source : printJson(value.source, { indent: null, sortKeys: false })!;
}

/** The patch as an RFC 6902 JSON Patch document, indented by two spaces. */
export function patchText(patch: readonly PatchOperation[]): string {
  if (patch.length === 0) return '[]';
  const lines = patch.map((operation) => {
    const head = `{"op": "${operation.op}", "path": ${JSON.stringify(operation.path)}`;
    return operation.op === 'remove' ? `  ${head}}` : `  ${head}, "value": ${valueText(operation.value)}}`;
  });
  return `[\n${lines.join(',\n')}\n]`;
}

/** One line per change: `+ path: value`, `- path: value` or `~ path: old -> new`. */
export function changesText(changes: readonly Change[]): string {
  return changes
    .map((change) => {
      const path = formatPath(change.path) || '(root)';
      switch (change.type) {
        case 'added':
          return `+ ${path}: ${valueText(change.value)}`;
        case 'removed':
          return `- ${path}: ${valueText(change.value)}`;
        case 'changed':
          return `~ ${path}: ${valueText(change.from)} -> ${valueText(change.to)}`;
      }
    })
    .join('\n');
}

export type TreeRow = {
  depth: number;
  text: string;
  mark: 'same' | 'added' | 'removed';
};

/**
 * Both documents as one indented tree: unchanged values once, removed values
 * marked from the first and added values from the second. Stops after `limit`
 * rows; `complete` says whether it got to the end.
 */
export function treeRows(root: DiffNode, limit: number): { rows: TreeRow[]; complete: boolean } {
  const rows: TreeRow[] = [];

  function push(depth: number, text: string, mark: TreeRow['mark']): boolean {
    if (rows.length >= limit) return false;
    rows.push({ depth, text, mark });
    return true;
  }

  function value(item: Value, depth: number, label: string, mark: TreeRow['mark']): boolean {
    if (item.kind === 'primitive') return push(depth, label + item.source, mark);
    const [open, close] = item.kind === 'array' ? ['[', ']'] : ['{', '}'];
    const children: [string, Value][] =
      item.kind === 'array'
        ? item.items.map((child) => ['', child])
        : item.names.map((name) => [`${JSON.stringify(name)}: `, item.members.get(name)!]);
    if (children.length === 0) return push(depth, label + open + close, mark);
    if (!push(depth, label + open, mark)) return false;
    for (const [childLabel, child] of children) {
      if (!value(child, depth + 1, childLabel, mark)) return false;
    }
    return push(depth, close, mark);
  }

  function node(item: DiffNode, depth: number, label: string): boolean {
    switch (item.kind) {
      case 'same':
        return value(item.value, depth, label, 'same');
      case 'added':
        return value(item.value, depth, label, 'added');
      case 'removed':
        return value(item.value, depth, label, 'removed');
      case 'replaced':
        return value(item.from, depth, label, 'removed') && value(item.to, depth, label, 'added');
      case 'object':
        if (!push(depth, `${label}{`, 'same')) return false;
        for (const member of item.members) {
          if (!node(member.node, depth + 1, `${JSON.stringify(member.name)}: `)) return false;
        }
        return push(depth, '}', 'same');
      case 'array':
        if (!push(depth, `${label}[`, 'same')) return false;
        for (const child of item.items) {
          if (!node(child.node, depth + 1, '')) return false;
        }
        return push(depth, ']', 'same');
    }
  }

  const complete = node(root, 0, '');
  return { rows, complete };
}
