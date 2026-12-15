import { printJson } from '@/json/print';

import { parseYaml, type YamlVersion } from './parse';
import { valueToYaml } from './stringify';
import { yamlToJs } from './to-js';
import { jsToJson } from './to-json';

function mapped(text: string, version: YamlVersion = '1.2') {
  const parsed = parseYaml(text, { version });
  if (!parsed.ok) throw new Error(parsed.error.message);
  const value = yamlToJs(parsed.documents[0], { mapAsMap: true });
  if (!value.ok) throw new Error(value.message);
  return jsToJson(value.value);
}

function json(text: string, version: YamlVersion = '1.2'): string {
  return printJson(mapped(text, version).node, { indent: null, sortKeys: false })!;
}

describe('jsToJson', () => {
  it('maps scalars, lists and mappings, keeping the order of keys', () => {
    expect(json('b: 1\n2: two\na: [x, true, null, 1.5, "s"]\n')).toBe('{"b":1,"2":"two","a":["x",true,null,1.5,"s"]}');
    expect(mapped('a: 1\n').notes).toEqual([]);
  });

  it('keeps every digit of large integers, as values and as keys', () => {
    expect(json('big: 123456789012345678901234567890\nneg: -9007199254740993\n')).toBe(
      '{"big":123456789012345678901234567890,"neg":-9007199254740993}',
    );
    expect(json('123456789012345678901234567890: x\n')).toBe('{"123456789012345678901234567890":"x"}');
  });

  it('writes other numbers as the double they stand for', () => {
    expect(json('[1.50, 0x1F, 0o17, 1e3, -0.0, 6.02e+23]')).toBe('[1.5,31,15,1000,-0,6.02e+23]');
  });

  it('turns keys that are not strings into strings and says so', () => {
    const result = mapped('1: a\ntrue: b\nnull: c\n1.5: d\n? [x, 1]\n: e\n? {k: v}\n: f\n');
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe(
      '{"1":"a","true":"b","null":"c","1.5":"d","[\\"x\\",1]":"e","{\\"k\\":\\"v\\"}":"f"}',
    );
    expect(result.notes).toEqual(['key']);
  });

  it('keeps the last value when two keys become the same string', () => {
    const result = mapped('1: a\nx: y\n"1": b\n');
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe('{"1":"b","x":"y"}');
    expect(result.notes).toEqual(['key', 'same-key']);
  });

  it('writes timestamps as ISO strings in YAML 1.1 and leaves them as text in 1.2', () => {
    const result = mapped('d: 2001-12-14\nt: 2001-12-14t21:59:43.10-05:00\n2002-01-01: k\n', '1.1');
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe(
      '{"d":"2001-12-14T00:00:00.000Z","t":"2001-12-15T02:59:43.100Z","2002-01-01T00:00:00.000Z":"k"}',
    );
    expect(result.notes).toEqual(['timestamp', 'key']);
    expect(json('d: 2001-12-14\n')).toBe('{"d":"2001-12-14"}');
    expect(json('d: !!timestamp 2001-12-14\n')).toBe('{"d":"2001-12-14T00:00:00.000Z"}');
  });

  it('writes binary as Base64 on one line', () => {
    const result = mapped('b: !!binary |\n  aGVsbG8g\n  d29ybGQ=\n');
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe('{"b":"aGVsbG8gd29ybGQ="}');
    expect(result.notes).toEqual(['binary']);
  });

  it('writes .inf, -.inf and .nan as strings', () => {
    const result = mapped('[.inf, -.Inf, .NaN, ".inf"]');
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe('[".inf","-.inf",".nan",".inf"]');
    expect(result.notes).toEqual(['not-finite']);
  });

  it('writes sets as arrays and ordered maps as objects', () => {
    const set = mapped('!!set {a, b}', '1.1');
    expect(printJson(set.node, { indent: null, sortKeys: false })).toBe('["a","b"]');
    expect(set.notes).toEqual(['set']);
    expect(json('!!omap [z: 1, a: 2]', '1.1')).toBe('{"z":1,"a":2}');
  });

  it('expands aliases and merge keys, the merged keys first', () => {
    expect(json('a: &a {x: 1, y: 2}\nb:\n  <<: *a\n  y: 3\nc: [*a]\n')).toBe(
      '{"a":{"x":1,"y":2},"b":{"x":1,"y":3},"c":[{"x":1,"y":2}]}',
    );
  });

  it('reads yes and no as booleans only in YAML 1.1', () => {
    expect(json('[yes, no, on, 017]', '1.1')).toBe('[true,false,true,15]');
    expect(json('[yes, no, on, 017]')).toBe('["yes","no","on",17]');
  });
});

describe('YAML to JSON to YAML to JSON', () => {
  const samples = [
    'name: app\nversion: 1.2.0\nports: [80, 443]\nbig: 123456789012345678901234567890\nnested: {a: [1, {b: null}]}\n',
    'yes: "yes"\nempty: ""\nquote: "a \\"b\\" c"\nlines: |\n  one\n  two\nunicode: "\\u00e9\\U0001F600"\n',
    '1: one\ntrue: t\n? [a, b]\n: list\nnum: "12"\ninf: .inf\nfloat: 3.25\n',
    'defaults: &d {retries: 3, timeout: 9007199254740993}\nservice:\n  <<: *d\n  timeout: 10\n',
  ];

  it.each(samples)('is stable for %j', (yaml) => {
    const first = json(yaml);
    // JSON is YAML 1.2, so it reads back to the same values, which print as YAML and back again.
    const parsed = parseYaml(first);
    if (!parsed.ok) throw new Error(parsed.error.message);
    const value = yamlToJs(parsed.documents[0]);
    if (!value.ok) throw new Error(value.message);
    const again = valueToYaml(value.value);
    expect(json(again)).toBe(first);
    expect(json(first)).toBe(first);
  });
});
