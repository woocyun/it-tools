import {
  changesText,
  diffJson,
  formatPath,
  MAX_DEPTH,
  numberKey,
  patchText,
  readSide,
  treeRows,
  type ArrayMode,
  type JsonDiff,
  type Value,
} from './json-diff';

function read(text: string): Value {
  const side = readSide(text);
  if (!side.ok || side.value === null) throw new Error(`not a document: ${text}`);
  return side.value;
}

function compare(a: string, b: string, arrays: ArrayMode = 'position'): JsonDiff {
  return diffJson(read(a), read(b), arrays);
}

/** The changes as `type path` strings, for short expectations. */
function summary(result: JsonDiff): string[] {
  return result.changes.map((change) => `${change.type} ${formatPath(change.path)}`);
}

// A small RFC 6902 implementation, independent of the code under test, on plain JavaScript values.

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function parsePointer(pointer: string): string[] {
  if (pointer === '') return [];
  expect(pointer.startsWith('/')).toBe(true);
  return pointer
    .slice(1)
    .split('/')
    .map((token) => token.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function arrayIndex(token: string, length: number, adding: boolean): number {
  expect(token).toMatch(/^(0|[1-9][0-9]*)$/);
  const index = Number(token);
  expect(index).toBeLessThanOrEqual(adding ? length : length - 1);
  return index;
}

function applyPatch(document: Json, patch: { op: string; path: string; value?: Json }[]): Json {
  let root = structuredClone(document);
  for (const operation of patch) {
    const tokens = parsePointer(operation.path);
    if (tokens.length === 0) {
      expect(operation.op).toBe('replace');
      root = structuredClone(operation.value!);
      continue;
    }
    let parent: Json = root;
    for (const token of tokens.slice(0, -1)) {
      parent = Array.isArray(parent)
        ? parent[arrayIndex(token, parent.length, false)]
        : (parent as Record<string, Json>)[token];
      expect(parent).toBeDefined();
    }
    const last = tokens[tokens.length - 1];
    if (Array.isArray(parent)) {
      const index = arrayIndex(last, parent.length, operation.op === 'add');
      if (operation.op === 'add') parent.splice(index, 0, structuredClone(operation.value!));
      else if (operation.op === 'remove') parent.splice(index, 1);
      else parent[index] = structuredClone(operation.value!);
    } else {
      const object = parent as Record<string, Json>;
      if (operation.op === 'add') {
        expect(Object.hasOwn(object, last)).toBe(false);
        object[last] = structuredClone(operation.value!);
      } else {
        expect(Object.hasOwn(object, last)).toBe(true);
        if (operation.op === 'remove') delete object[last];
        else object[last] = structuredClone(operation.value!);
      }
    }
  }
  return root;
}

/** Checks that the patch, read back as JSON, turns `a` into `b`. */
function expectPatchWorks(a: string, b: string, arrays: ArrayMode) {
  const result = compare(a, b, arrays);
  const patch = JSON.parse(patchText(result.patch));
  expect(applyPatch(JSON.parse(a), patch)).toEqual(JSON.parse(b));
  return result;
}

describe('readSide', () => {
  it('reads empty text as no document', () => {
    expect(readSide('  \n')).toEqual({ ok: true, value: null });
  });

  it("gives the JSON formatter's error message with its line and column", () => {
    expect(readSide('{\n  "a": 1,\n}')).toEqual({
      ok: false,
      message: 'Line 2, column 9: There is an extra comma before "}".',
    });
    expect(readSide("{'a': 1}")).toEqual({
      ok: false,
      message: 'Line 1, column 2: Strings need double quotes, not single quotes.',
    });
  });

  it('refuses documents nested too deeply to compare', () => {
    const deep = '['.repeat(MAX_DEPTH + 1) + ']'.repeat(MAX_DEPTH + 1);
    const side = readSide(deep);
    expect(side.ok).toBe(false);
    expect(readSide('['.repeat(MAX_DEPTH) + ']'.repeat(MAX_DEPTH)).ok).toBe(true);
  });
});

describe('numberKey', () => {
  it('gives the same key to numbers of the same value', () => {
    const same = ['1', '1.0', '10e-1', '0.1E1', '1.000e+0', '100e-2'];
    expect(new Set(same.map(numberKey))).toEqual(new Set(['1e0']));
    expect(numberKey('0')).toBe(numberKey('-0'));
    expect(numberKey('0.000')).toBe(numberKey('0e10'));
    expect(numberKey('-12.5')).toBe(numberKey('-125e-1'));
  });

  it('keeps every digit of large and precise numbers', () => {
    expect(numberKey('12345678901234567890')).not.toBe(numberKey('12345678901234567891'));
    expect(numberKey('0.10000000000000000001')).not.toBe(numberKey('0.1'));
    expect(numberKey('1e400')).not.toBe(numberKey('1e401'));
    expect(numberKey('-1')).not.toBe(numberKey('1'));
  });
});

describe('diffJson', () => {
  it('finds nothing between documents that hold the same data', () => {
    const result = compare('{"a": 1, "b": [true, null, "x"]}', '{ "b": [true,null,"\\u0078"], "a": 1.0 }');
    expect(result.changes).toEqual([]);
    expect(result.patch).toEqual([]);
    expect(patchText(result.patch)).toBe('[]');
  });

  it('lists added, removed and changed members at any depth', () => {
    const result = compare(
      '{"name": "Ada", "age": 36, "address": {"city": "London", "zip": "N1"}}',
      '{"name": "Ada", "address": {"city": "Paris", "country": "FR"}, "email": "ada@example.com"}',
    );
    expect(summary(result)).toEqual([
      'removed age',
      'changed address.city',
      'removed address.zip',
      'added address.country',
      'added email',
    ]);
    expect([result.added, result.removed, result.changed]).toEqual([2, 2, 1]);
  });

  it('shows the old and new values as written', () => {
    const result = compare('{"n": 12345678901234567890}', '{"n": 12345678901234567891}');
    expect(changesText(result.changes)).toBe('~ n: 12345678901234567890 -> 12345678901234567891');
    expect(patchText(result.patch)).toBe('[\n  {"op": "replace", "path": "/n", "value": 12345678901234567891}\n]');
  });

  it('reports a change of type as one change', () => {
    const result = compare('{"a": {"b": 1}}', '{"a": [1]}');
    expect(summary(result)).toEqual(['changed a']);
    expect(changesText(result.changes)).toBe('~ a: {"b":1} -> [1]');
  });

  it('replaces the whole document when the roots differ', () => {
    const result = compare('1', '"one"');
    expect(changesText(result.changes)).toBe('~ (root): 1 -> "one"');
    expect(result.patch).toEqual([expect.objectContaining({ op: 'replace', path: '' })]);
  });

  it('writes paths with brackets for keys that are not identifiers', () => {
    const result = compare(
      '{"users": [{"email": "a"}, {"email": "b"}, {"email": "c"}]}',
      '{"users": [{"email": "a"}, {"email": "b"}, {"email": "d"}], "first name": 1, "a/b~c": 2, "$ok_1": 3}',
    );
    expect(summary(result)).toEqual([
      'changed users[2].email',
      'added ["first name"]',
      'added ["a/b~c"]',
      'added $ok_1',
    ]);
    expect(result.patch.map((operation) => operation.path)).toEqual([
      '/users/2/email',
      '/first name',
      '/a~1b~0c',
      '/$ok_1',
    ]);
  });

  it('compares arrays by position by default', () => {
    const result = compare('[1, 2, 3]', '[0, 1, 2, 3]');
    expect(summary(result)).toEqual(['changed [0]', 'changed [1]', 'changed [2]', 'added [3]']);
  });

  it('finds an inserted item as one insertion when matching by content', () => {
    const result = compare('[1, 2, 3]', '[0, 1, 2, 3]', 'content');
    expect(summary(result)).toEqual(['added [0]']);
    expect(result.patch).toEqual([expect.objectContaining({ op: 'add', path: '/0' })]);
  });

  it('matches items by content whatever their key order or number format', () => {
    const result = compare('[{"a": 1, "b": 2}, {"c": 3}]', '[{"x": 0}, {"b": 2.0, "a": 1}, {"c": 3}]', 'content');
    expect(summary(result)).toEqual(['added [0]']);
  });

  it('shows the changes inside an edited item when matching by content', () => {
    const result = compare(
      '[{"id": 1, "v": "a"}, {"id": 2, "v": "b"}, {"id": 3, "v": "c"}]',
      '[{"id": 1, "v": "a"}, {"id": 2, "v": "B"}, {"id": 3, "v": "c"}]',
      'content',
    );
    expect(summary(result)).toEqual(['changed [1].v']);
  });

  it('numbers removed items in the first document and others in the second', () => {
    const result = compare('["a", "b", "c", "d"]', '["b", "x", "c"]', 'content');
    expect(summary(result)).toEqual(['removed [0]', 'added [1]', 'removed [3]']);
    expect(result.patch.map(({ op, path }) => `${op} ${path}`)).toEqual(['remove /0', 'add /1', 'remove /3']);
  });

  it('removes extra items when the second array is shorter', () => {
    const result = expectPatchWorks('[1, 2, 3, 4]', '[1, 2]', 'position');
    expect(summary(result)).toEqual(['removed [2]', 'removed [3]']);
  });

  it('uses the last value of a repeated key, as JSON.parse does', () => {
    expect(compare('{"a": 1, "a": 2}', '{"a": 2}').changes).toEqual([]);
  });

  it('copies the changes as text', () => {
    const result = compare('{"a": 1, "b": [1, 2]}', '{"b": [1], "c": {"d": null}}');
    expect(changesText(result.changes)).toBe(['- a: 1', '- b[1]: 2', '+ c: {"d":null}'].join('\n'));
  });
});

describe('patch', () => {
  const pairs: [string, string][] = [
    ['{}', '{"a": 1}'],
    ['{"a": 1}', '{}'],
    ['[]', '[1, 2, 3]'],
    ['[1, 2, 3]', '[]'],
    ['[1, 2, 3]', '[3, 2, 1]'],
    ['["a", "b", "c", "d"]', '["b", "x", "c"]'],
    ['{"a": [1, {"b": [2, 3]}], "c": "d"}', '{"a": [0, 1, {"b": [3]}, 4], "e": {"f": []}}'],
    ['{"a/b": {"~": 1}}', '{"a/b": {"~": 2, "": 3}}'],
    ['[[1, 2], [3, 4]]', '[[1], [2, 3, 4], [5]]'],
    ['true', '{"a": 1}'],
  ];

  it.each(pairs)('turns %s into %s', (a, b) => {
    expectPatchWorks(a, b, 'position');
    expectPatchWorks(a, b, 'content');
  });

  it('turns random documents into each other', () => {
    // A fixed seed, so a failure can be repeated.
    let seed = 42;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
    const generate = (level: number): Json => {
      const roll = random();
      if (level > 3 || roll < 0.4) return pick([0, 1, 2, 'a', 'b', true, null]);
      const length = Math.floor(random() * 5);
      if (roll < 0.7) return Array.from({ length }, () => generate(level + 1));
      const object: Record<string, Json> = {};
      for (let i = 0; i < length; i++) object[pick(['a', 'b', 'c', 'd/e', 'f~g'])] = generate(level + 1);
      return object;
    };
    for (let run = 0; run < 300; run++) {
      const a = JSON.stringify(generate(0));
      const b = JSON.stringify(generate(0));
      expectPatchWorks(a, b, 'position');
      expectPatchWorks(a, b, 'content');
    }
  });
});

describe('treeRows', () => {
  it('shows both documents as one tree with the changes marked', () => {
    const result = compare('{"a": 1, "b": [1, 2], "c": true}', '{"a": 2, "b": [1, 2, 3], "d": {}}');
    const { rows, complete } = treeRows(result.root, 100);
    expect(complete).toBe(true);
    expect(rows.map(({ depth, text, mark }) => `${mark[0]} ${'  '.repeat(depth)}${text}`)).toEqual([
      's {',
      'r   "a": 1',
      'a   "a": 2',
      's   "b": [',
      's     1',
      's     2',
      'a     3',
      's   ]',
      'r   "c": true',
      'a   "d": {}',
      's }',
    ]);
  });

  it('stops at the limit', () => {
    const result = compare('[1, 2, 3, 4, 5]', '[1, 2, 3, 4, 5, 6]');
    const { rows, complete } = treeRows(result.root, 4);
    expect(rows).toHaveLength(4);
    expect(complete).toBe(false);
  });
});
