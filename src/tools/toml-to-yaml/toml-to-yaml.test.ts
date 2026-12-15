import { convertYamlToToml } from '../yaml-to-toml/yaml-to-toml';
import type { ValueToYamlOptions } from '@/yaml/stringify';

import { convertTomlToYaml, describeNote } from './toml-to-yaml';

const OPTIONS: ValueToYamlOptions = { indent: 2, shortFlow: true, quoteYaml11: true };
const TO_TOML = { inlineSmallTables: false, multilineStrings: true } as const;

/** Exercises most of TOML 1.0, with keys that look like integers to show their order is kept. */
const SAMPLE = `# A sample
title = "TOML \\"example\\""
2 = "two"
1 = "one"
big = 9223372036854775807
float = 1.0
infinite = -inf
missing = nan
yes = "on"
when = 1979-05-27T07:32:00-08:00
day = 1979-05-27
text = """
Roses are red
Violets are blue"""
mixed = [ 1, "a", [2.5, true] ]
point = { y = 2, x = 1 }

[server."alpha beta"]
ip = "10.0.0.1"

[[products]]
name = "Hammer"
sku = 738594937

[[products]]
name = "Nail"
`;

function yaml(text: string, options: ValueToYamlOptions = OPTIONS) {
  const result = convertTomlToYaml(text, options);
  if (result.kind !== 'ok') throw new Error(result.kind === 'error' ? result.message : 'empty');
  return result.yaml;
}

describe('convertTomlToYaml', () => {
  it('converts a whole document', () => {
    expect(yaml(SAMPLE)).toBe(
      [
        'title: TOML "example"',
        '"2": two',
        '"1": one',
        'big: 9223372036854775807',
        'float: 1.0',
        'infinite: -.inf',
        'missing: .nan',
        '"yes": "on"',
        'when: !!timestamp "1979-05-27T07:32:00-08:00"',
        'day: !!timestamp "1979-05-27"',
        'text: |-',
        '  Roses are red',
        '  Violets are blue',
        'mixed:',
        '  - 1',
        '  - a',
        '  - [ 2.5, true ]',
        'point: { "y": 2, x: 1 }',
        'server:',
        '  alpha beta: { ip: 10.0.0.1 }',
        'products:',
        '  - { name: Hammer, sku: 738594937 }',
        '  - { name: Nail }',
        '',
      ].join('\n'),
    );
  });

  it('passes the print options on', () => {
    expect(yaml('[a]\nb = [1]\n', { indent: 4, shortFlow: false, quoteYaml11: false })).toBe('a:\n    b:\n        - 1\n');
  });

  it('reads back the same TOML after a trip through YAML to TOML', () => {
    // Without quoting for YAML 1.1, `yes` is a boolean key to a YAML 1.1 reader.
    for (const [version, quoteYaml11] of [['1.2', true], ['1.2', false], ['1.1', true]] as const) {
      const options = { ...OPTIONS, quoteYaml11 };
      const back = convertYamlToToml(yaml(SAMPLE, options), { version, ...TO_TOML });
      if (back.kind !== 'ok') throw new Error(back.kind === 'error' ? back.message : 'empty');
      expect(back.notes).toEqual([]);
      expect(yaml(back.toml, options)).toBe(yaml(SAMPLE, options));
    }
  });

  it('reads back the same YAML after a trip through YAML to TOML', () => {
    const text = 'a: !!timestamp 2001-12-14T21:59:43.10-05:00\nb: !!timestamp 2002-12-14\nc: 1.0\nd: 12345678901234567\ne: .inf\n';
    const toml = convertYamlToToml(text, { version: '1.2', ...TO_TOML });
    expect(toml.kind === 'ok' && yaml(toml.toml, { ...OPTIONS, quoteYaml11: false })).toBe(text);
  });

  it('notes local date-times and times', () => {
    expect(convertTomlToYaml('a = 1979-05-27T07:32:00\nb = 07:32:00.5\n', { ...OPTIONS, shortFlow: false })).toEqual({
      kind: 'ok',
      yaml: 'a: "1979-05-27T07:32:00"\nb: "07:32:00.5"\n',
      notes: ['local-time'],
    });
  });

  it('is empty for whitespace and an empty mapping for comments only', () => {
    expect(convertTomlToYaml(' \n', OPTIONS)).toEqual({ kind: 'empty' });
    expect(convertTomlToYaml('# nothing\n', OPTIONS)).toEqual({ kind: 'ok', yaml: '{}\n', notes: [] });
  });

  it('reports a TOML error with its line and column', () => {
    const result = convertTomlToYaml('a = 1\na = 2\n', OPTIONS);
    expect(result.kind === 'error' && result.message).toMatch(/^Line 2, column \d+: \S/);
  });
});

describe('describeNote', () => {
  it('explains each note', () => {
    expect(describeNote('local-time')).toMatch(/as strings/);
  });
});
