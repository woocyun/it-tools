import { parseToml } from '@/toml/parse';

import { convertYamlToToml, describeNote } from './yaml-to-toml';

const OPTIONS = { version: '1.2', inlineSmallTables: false, multilineStrings: true } as const;

describe('convertYamlToToml', () => {
  it('converts a config file', () => {
    const text = [
      'title: Example',
      'owner:',
      '  name: Tom',
      '  dob: !!timestamp 1979-05-27T07:32:00-08:00',
      'database:',
      '  ports: [8000, 8001, 8002]',
      '  enabled: true',
      '  temp_targets: {cpu: 79.5, case: 72.0}',
      'servers:',
      '  - name: alpha',
      '    ip: 10.0.0.1',
      '  - name: beta',
      '    ip: 10.0.0.2',
      '',
    ].join('\n');
    const result = convertYamlToToml(text, OPTIONS);
    expect(result).toEqual({
      kind: 'ok',
      toml: [
        'title = "Example"',
        '',
        '[owner]',
        'name = "Tom"',
        'dob = 1979-05-27T07:32:00-08:00',
        '',
        '[database]',
        'ports = [8000, 8001, 8002]',
        'enabled = true',
        '',
        '[database.temp_targets]',
        'cpu = 79.5',
        'case = 72.0',
        '',
        '[[servers]]',
        'name = "alpha"',
        'ip = "10.0.0.1"',
        '',
        '[[servers]]',
        'name = "beta"',
        'ip = "10.0.0.2"',
        '',
      ].join('\n'),
      notes: [],
      warnings: [],
    });
    expect(result.kind === 'ok' && parseToml(result.toml).ok).toBe(true);
  });

  it('passes the print options on', () => {
    expect(convertYamlToToml('p: {x: 1}\ns: "a\\nb"\n', { ...OPTIONS, inlineSmallTables: true, multilineStrings: false })).toMatchObject({
      toml: 'p = { x = 1 }\ns = "a\\nb"\n',
    });
  });

  it('reads YAML 1.1 when asked', () => {
    expect(convertYamlToToml('a: on\nd: 2001-12-14\n', { ...OPTIONS, version: '1.1' })).toMatchObject({
      toml: 'a = true\nd = 2001-12-14\n',
    });
  });

  it('is empty for whitespace, comments and an empty document', () => {
    for (const text of ['', '  \n', '# just a comment\n', '---\n']) {
      expect(convertYamlToToml(text, OPTIONS)).toEqual({ kind: 'empty', warnings: [] });
    }
  });

  it('gives an empty TOML document for an empty mapping', () => {
    expect(convertYamlToToml('{}\n', OPTIONS)).toEqual({ kind: 'ok', toml: '', notes: [], warnings: [] });
  });

  it('shows YAML errors with the line and column', () => {
    expect(convertYamlToToml('a: [1, 2\n', OPTIONS)).toMatchObject({ kind: 'error', message: expect.stringMatching(/^Line \d+, column \d+: /) });
  });

  it('keeps warnings with the result', () => {
    const result = convertYamlToToml('a: 1\na: 2\n', OPTIONS);
    expect(result).toMatchObject({
      kind: 'ok',
      toml: 'a = 2\n',
      warnings: [{ line: 2, column: 1, message: 'This key is repeated. The last value is used.' }],
    });
  });

  it('refuses several documents, pointing at the second', () => {
    expect(convertYamlToToml('a: 1\n---\nb: 2\n---\nc: 3\n', OPTIONS)).toEqual({
      kind: 'error',
      message: 'Line 2, column 1: The text has 3 YAML documents, but a TOML file holds one. Convert them one at a time.',
      warnings: [],
    });
  });

  it('refuses a top level that is not a mapping, and null in a list', () => {
    expect(convertYamlToToml('- a\n', OPTIONS)).toMatchObject({ kind: 'error', message: expect.stringContaining('not a list') });
    expect(convertYamlToToml('a: [~]\n', OPTIONS)).toMatchObject({ kind: 'error', message: expect.stringMatching(/^a\[0\] is null/) });
  });

  it('reports notes once each', () => {
    expect(convertYamlToToml('a: ~\nb: ~\nc: 99999999999999999999\n', OPTIONS)).toMatchObject({ notes: ['null', 'big-number'] });
  });

  it('describes every note', () => {
    for (const note of ['null', 'big-number', 'utc', 'key', 'same-key', 'binary', 'set'] as const) {
      expect(describeNote(note)).toMatch(/\.$/);
    }
  });
});
