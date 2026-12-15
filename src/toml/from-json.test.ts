import { parseJson, type JsonNode } from '@/json/parse';

import { jsonToToml, MAX_DEPTH } from './from-json';
import { parseToml } from './parse';
import { printToml, type TomlPrintOptions } from './stringify';
import { tomlToJson } from './to-json';

function json(text: string): JsonNode {
  const parsed = parseJson(text);
  if (!parsed.ok || parsed.node === null) throw new Error(`Bad test JSON: ${text}`);
  return parsed.node;
}

function toToml(text: string, options?: TomlPrintOptions): string {
  const result = jsonToToml(json(text));
  if (!result.ok) throw new Error(result.message);
  return printToml(result.table, options);
}

/** A JSON value as comparable data: keys sorted, numbers by value, integers with every digit. */
function canonical(node: JsonNode): unknown {
  if (typeof node === 'string') {
    if (/^-?[0-9]+$/.test(node)) return `int:${BigInt(node)}`;
    if (/^-?[0-9]/.test(node)) return `float:${Number(node)}`;
    return JSON.parse(node);
  }
  if (node.type === 'array') return node.values.map(canonical);
  const members = new Map<string, unknown>();
  node.keys.forEach((key, index) => members.set(JSON.parse(key) as string, canonical(node.values[index])));
  return Object.fromEntries([...members].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** JSON -> TOML -> JSON through the TOML parser. */
function roundTrip(text: string, options?: TomlPrintOptions): unknown {
  const toml = toToml(text, options);
  const parsed = parseToml(toml);
  if (!parsed.ok) throw new Error(`${parsed.error.message} at ${parsed.error.line}:${parsed.error.column} in\n${toml}`);
  return canonical(tomlToJson(parsed.table).node);
}

const ALL_OPTIONS: TomlPrintOptions[] = [
  {},
  { inlineSmallTables: true },
  { multilineStrings: false },
  { inlineSmallTables: true, multilineStrings: false },
];

describe('jsonToToml', () => {
  it('converts objects to tables and keeps every digit of 64-bit integers', () => {
    expect(toToml('{"a": 1, "b": 1.50, "c": -9223372036854775808, "d": 9223372036854775807, "e": 1E+2, "f": -0}')).toBe(
      'a = 1\nb = 1.50\nc = -9223372036854775808\nd = 9223372036854775807\ne = 1E+2\nf = -0\n',
    );
  });

  it('keeps strings that look like dates or numbers as strings', () => {
    expect(toToml('{"day": "1979-05-27", "n": "42", "yes": "true"}')).toBe('day = "1979-05-27"\nn = "42"\nyes = "true"\n');
  });

  it('refuses JSON that is not an object', () => {
    for (const [text, what] of [
      ['[1]', 'an array'],
      ['"x"', 'a string'],
      ['1', 'a number'],
      ['true', 'true'],
      ['null', 'null'],
    ]) {
      expect(jsonToToml(json(text))).toEqual({ ok: false, message: expect.stringContaining(`at the top, not ${what}.`) });
    }
  });

  it('leaves out members that are null, with a note', () => {
    const result = jsonToToml(json('{"a": null, "b": {"c": null, "d": 1}}'));
    expect(result).toEqual({ ok: true, table: expect.anything(), notes: ['null'] });
    if (result.ok) expect(printToml(result.table)).toBe('[b]\nd = 1\n');
  });

  it('refuses null in an array, naming where it is', () => {
    expect(jsonToToml(json('{"a b": {"list": [1, [2, null]]}}'))).toEqual({
      ok: false,
      message:
        '"a b".list[1][1] is null. TOML has no null, and leaving it out would move the items after it. Remove it or use another value.',
    });
  });

  it('writes numbers TOML cannot hold as strings, with a note', () => {
    const result = jsonToToml(json('{"big": 9223372036854775808, "small": -9223372036854775809, "huge": 1e400}'));
    expect(result).toEqual({ ok: true, table: expect.anything(), notes: ['big-number'] });
    if (result.ok) {
      expect(printToml(result.table)).toBe('big = "9223372036854775808"\nsmall = "-9223372036854775809"\nhuge = "1e400"\n');
    }
  });

  it('keeps the first place and last value of a repeated key', () => {
    expect(toToml('{"a": 1, "b": 2, "a": 3}')).toBe('a = 3\nb = 2\n');
    expect(jsonToToml(json('{"a": 1, "a": null}'))).toEqual({
      ok: true,
      table: { type: 'table', keys: [], values: [] },
      notes: ['null'],
    });
  });

  it('refuses lone surrogates', () => {
    expect(jsonToToml(json('{"a": ["\\ud800"]}'))).toEqual({
      ok: false,
      message: expect.stringMatching(/^The string at a\[0\] has half of a UTF-16 surrogate pair/),
    });
    expect(jsonToToml(json('{"\\udc00": 1}'))).toEqual({
      ok: false,
      message: expect.stringMatching(/^The key "\\uDC00" has half/),
    });
  });

  it('refuses nesting too deep to print', () => {
    const text = `{"a": ${'['.repeat(MAX_DEPTH)}${']'.repeat(MAX_DEPTH)}}`;
    expect(jsonToToml(json(text))).toEqual({ ok: false, message: expect.stringMatching(/nested more than 500 levels/) });
  });
});

describe('JSON -> TOML -> JSON', () => {
  const cases: Record<string, string> = {
    'nested tables': '{"title": "x", "owner": {"name": "Tom", "dob": {"year": 1979}}, "database": {"ports": [8000, 8001]}}',
    'arrays of tables': JSON.stringify({
      products: [{ name: 'Hammer', sku: 738594937 }, {}, { name: 'Nail', color: 'gray', parts: [{ id: 1 }, { id: 2 }] }],
      nested: { items: [{ a: { b: [{ c: 1 }] } }] },
    }),
    'quoted keys': JSON.stringify({ '': 1, 'a.b': 2, 'with space': { 'x"y': 3, 'back\\slash': 4 }, '\u00e9': 5, '1': 6, '-': 7 }),
    unicode: JSON.stringify({ text: 'caf\u00e9 \u{1f600} \u4e2d\u6587', control: '\u0000\u0007\u007f\u2028', '\u{1f511}': 'key' }),
    'multi-line strings': JSON.stringify({
      text: 'one\ntwo\n\nthree\n',
      quotes: 'a\n"""b""""',
      endQuote: 'x\n"',
      crlf: 'a\r\nb',
      tabs: '\tindented\n\t\tmore',
      backslash: 'C:\\path\\\nnext',
      leading: '\nstart',
      inArray: ['a\nb', 'c'],
    }),
    floats: '{"a": 1.0, "b": -0.0, "c": 3.14159, "d": 6.02e23, "e": 1E-7, "f": 1.7976931348623157e308, "g": 5e-324}',
    integers: '{"a": 0, "b": -1, "c": 9007199254740993, "d": 9223372036854775807, "e": -9223372036854775808}',
    'mixed and empty arrays': '{"a": [1, "two", 3.0, true, [4], {"five": 5}], "b": [], "c": [[], [{}]], "d": [[{"x": 1}]]}',
    'empty tables': '{"a": {}, "b": {"c": {}}, "d": [{}], "e": {"f": [{}]}}',
    'dates stay strings': '{"day": "1979-05-27", "at": "1979-05-27T07:32:00Z", "time": "07:32:00"}',
    'long arrays': JSON.stringify({ words: Array.from({ length: 30 }, (_, index) => `word number ${index}`) }),
    'small tables': '{"point": {"x": 1, "y": 2}, "list": [{"p": {"q": 1}}], "deep": {"a": {"b": {"c": {}}}}}',
  };

  for (const [name, text] of Object.entries(cases)) {
    it(`keeps ${name}`, () => {
      for (const options of ALL_OPTIONS) expect(roundTrip(text, options)).toEqual(canonical(json(text)));
    });
  }

  it('drops null members and turns big numbers into strings', () => {
    const text = '{"a": null, "b": {"c": null}, "big": 18446744073709551616, "inf": 1e999}';
    expect(roundTrip(text)).toEqual({ b: {}, big: '18446744073709551616', inf: '1e999' });
  });
});
