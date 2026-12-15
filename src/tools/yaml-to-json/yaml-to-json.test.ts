import { convertYamlToJson, describeNotes } from './yaml-to-json';

const pretty = { version: '1.2', indent: '2' } as const;
const minified = { version: '1.2', indent: null } as const;

describe('convertYamlToJson', () => {
  it('prints one document with the chosen indent', () => {
    expect(convertYamlToJson('a: 1\nb: [x]\n', pretty)).toEqual({
      kind: 'ok',
      json: '{\n  "a": 1,\n  "b": [\n    "x"\n  ]\n}',
      documents: 1,
      notes: [],
      warnings: [],
    });
    const tab = convertYamlToJson('a: 1\n', { version: '1.2', indent: 'tab' });
    expect(tab.kind === 'ok' && tab.json).toBe('{\n\t"a": 1\n}');
    const four = convertYamlToJson('a: 1\n', { version: '1.2', indent: '4' });
    expect(four.kind === 'ok' && four.json).toBe('{\n    "a": 1\n}');
  });

  it('keeps every digit of large integers', () => {
    const result = convertYamlToJson('id: 98765432109876543210\n', minified);
    expect(result.kind === 'ok' && result.json).toBe('{"id":98765432109876543210}');
  });

  it('gives several documents as an array', () => {
    const result = convertYamlToJson('a: 1\n---\n- 2\n---\n', minified);
    expect(result.kind === 'ok' && result.json).toBe('[{"a":1},[2],null]');
    expect(result.kind === 'ok' && result.documents).toBe(3);
  });

  it('is empty for comments only', () => {
    expect(convertYamlToJson('# nothing\n', minified)).toEqual({ kind: 'empty', warnings: [] });
  });

  it('reports a YAML error with its line and column', () => {
    const result = convertYamlToJson('a: 1\nb: [1, 2\n', minified);
    expect(result.kind).toBe('error');
    expect(result.kind === 'error' && result.message).toMatch(/^Line \d+, column \d+: /);
    expect(convertYamlToJson('a: *missing\n', minified)).toEqual({
      kind: 'error',
      message: 'Line 1, column 4: There is no anchor "&missing" before this alias.',
      warnings: [],
    });
  });

  it('refuses circular aliases', () => {
    const result = convertYamlToJson('a: &a [1, *a]\n', minified);
    expect(result.kind === 'error' && result.message).toBe(
      'An alias refers to the node it is in, so it cannot be expanded.',
    );
    expect(result.warnings).toHaveLength(1);
  });

  it('refuses aliases that expand too far, naming the document', () => {
    const lines = ['a: &a [x, x, x, x, x, x, x, x, x, x]'];
    for (let level = 1; level < 6; level++) {
      const name = String.fromCharCode(97 + level);
      lines.push(`${name}: &${name} [${Array(10).fill(`*${String.fromCharCode(96 + level)}`).join(', ')}]`);
    }
    const result = convertYamlToJson(`ok: 1\n---\n${lines.join('\n')}\n`, minified);
    expect(result.kind === 'error' && result.message).toBe(
      'Document 2: Expanding the aliases would make more than 100,000 values.',
    );
    expect(result.warnings).toHaveLength(1);
  });

  it('keeps going with a warning when a key is repeated', () => {
    const result = convertYamlToJson('a: 1\na: 2\n', minified);
    expect(result).toEqual({
      kind: 'ok',
      json: '{"a":2}',
      documents: 1,
      notes: [],
      warnings: [{ message: 'This key is repeated. The last value is used.', line: 2, column: 1 }],
    });
  });

  it('reads YAML 1.1 types when asked', () => {
    const result = convertYamlToJson('on: yes\nwhen: 2001-12-14\n', { version: '1.1', indent: null });
    expect(result.kind === 'ok' && result.json).toBe('{"true":true,"when":"2001-12-14T00:00:00.000Z"}');
    expect(result.kind === 'ok' && result.notes).toEqual(['key', 'timestamp']);
  });
});

describe('describeNotes', () => {
  it('explains several documents and each kind of change', () => {
    expect(describeNotes(1, [])).toEqual([]);
    expect(describeNotes(2, ['not-finite'])).toEqual([
      'The text has 2 documents, so the JSON is an array with one item for each.',
      '.inf, -.inf and .nan are written as the strings ".inf", "-.inf" and ".nan".',
    ]);
  });
});
