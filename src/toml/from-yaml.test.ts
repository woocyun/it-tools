import { parseYaml, type YamlVersion } from '@/yaml/parse';

import { MAX_DEPTH } from './from-json';
import { floatText, fromSource, yamlToToml } from './from-yaml';
import { parseToml } from './parse';
import { printToml, type TomlPrintOptions } from './stringify';

function convert(text: string, version: YamlVersion = '1.2') {
  const parsed = parseYaml(text, { version });
  if (!parsed.ok) throw new Error(parsed.error.message);
  return yamlToToml(parsed.documents[0]);
}

function toToml(text: string, options?: TomlPrintOptions, version?: YamlVersion): string {
  const result = convert(text, version);
  if (!result.ok) throw new Error(result.message);
  return printToml(result.table, options);
}

function notes(text: string, version?: YamlVersion) {
  const result = convert(text, version);
  return result.ok ? result.notes : result.message;
}

/** YAML -> TOML -> the TOML parser's values, with dates as their text. */
function roundTrip(text: string, options?: TomlPrintOptions, version?: YamlVersion): unknown {
  const toml = toToml(text, options, version);
  const parsed = parseToml(toml);
  if (!parsed.ok) throw new Error(`${parsed.error.message} at ${parsed.error.line}:${parsed.error.column} in\n${toml}`);
  return JSON.parse(
    JSON.stringify(parsed.table, (_key, value: unknown) => (typeof value === 'bigint' ? `int:${value}` : value)),
  );
}

describe('yamlToToml', () => {
  it('writes mappings as tables and keeps key order, even keys that look like numbers', () => {
    expect(toToml('name: app\n2: two\n1: one\nserver:\n  port: 8080\n')).toBe(
      'name = "app"\n2 = "two"\n1 = "one"\n\n[server]\nport = 8080\n',
    );
  });

  it('keeps integers and floats apart and every digit of 64-bit integers', () => {
    expect(toToml('a: 1\nb: 1.0\nc: 1e3\nd: 1.50\ne: 0x1F\nf: -0.0\ng: 9223372036854775807\nh: -9223372036854775808\n')).toBe(
      'a = 1\nb = 1.0\nc = 1000.0\nd = 1.5\ne = 31\nf = -0.0\ng = 9223372036854775807\nh = -9223372036854775808\n',
    );
    expect(roundTrip('a: 1\nb: 1.0\ng: 9223372036854775807\nh: 1.0e+30\n')).toEqual({
      a: 'int:1',
      b: 1,
      g: 'int:9223372036854775807',
      h: 1e30,
    });
  });

  it('writes .inf, -.inf and .nan as TOML inf, -inf and nan', () => {
    expect(toToml('a: .inf\nb: -.inf\nc: .nan\nd: [.Inf, .NaN]\n')).toBe('a = inf\nb = -inf\nc = nan\nd = [inf, nan]\n');
    const back = parseToml(toToml('a: .inf\nb: -.inf\nc: .nan\n'));
    expect(back.ok && back.table).toEqual({ a: Infinity, b: -Infinity, c: NaN });
    expect(notes('a: .inf\n')).toEqual([]);
  });

  it('writes integers beyond 64 bits as strings, with a note', () => {
    expect(toToml('a: 9223372036854775808\nb: -9223372036854775809\n')).toBe(
      'a = "9223372036854775808"\nb = "-9223372036854775809"\n',
    );
    expect(notes('a: 99999999999999999999\n')).toEqual(['big-number']);
    expect(roundTrip('a: 99999999999999999999\n')).toEqual({ a: '99999999999999999999' });
  });

  it('leaves out keys whose value is null, with a note', () => {
    expect(toToml('a: ~\nb: 1\nc: null\nd:\n')).toBe('b = 1\n');
    expect(notes('a: ~\n')).toEqual(['null']);
    expect(roundTrip('a: ~\nb: {c: null, d: 2}\n')).toEqual({ b: { d: 'int:2' } });
  });

  it('refuses null in a list, naming where it is', () => {
    expect(convert('a b:\n  list: [1, [2, ~]]\n')).toEqual({
      ok: false,
      message:
        '"a b".list[1][1] is null. TOML has no null, and leaving it out would move the items after it. Remove it or use another value.',
    });
    expect(convert('- 1\n').ok).toBe(false);
  });

  it('writes timestamps as TOML dates and date-times, keeping the offset and fraction as written', () => {
    const text =
      'date: !!timestamp 2001-12-14\nzoned: !!timestamp 2001-12-14t21:59:43.10-05:00\nspaced: !!timestamp 2001-12-14 21:59:43.10 -5\nutc: !!timestamp 2001-12-15T02:59:43.1Z\n';
    expect(toToml(text)).toBe(
      'date = 2001-12-14\nzoned = 2001-12-14T21:59:43.10-05:00\nspaced = 2001-12-14T21:59:43.10-05:00\nutc = 2001-12-15T02:59:43.1Z\n',
    );
    expect(notes(text)).toEqual([]);
    const back = parseToml(toToml(text));
    if (!back.ok) throw new Error(back.error.message);
    expect((back.table.date as Date).toISOString()).toBe('2001-12-14');
    expect((back.table.zoned as Date).getTime()).toBe(Date.UTC(2001, 11, 15, 2, 59, 43, 100));
    expect((back.table.spaced as Date).getTime()).toBe(Date.UTC(2001, 11, 15, 2, 59, 43, 100));
    expect((back.table.utc as Date).getTime()).toBe(Date.UTC(2001, 11, 15, 2, 59, 43, 100));
  });

  it('reads plain dates as timestamps only in YAML 1.1', () => {
    expect(toToml('d: 2001-12-14\n')).toBe('d = "2001-12-14"\n');
    expect(toToml('d: 2001-12-14\n', undefined, '1.1')).toBe('d = 2001-12-14\n');
  });

  it('writes timestamps with no time zone in UTC, with a note', () => {
    expect(toToml('t: !!timestamp 2001-12-14 21:59:43\n')).toBe('t = 2001-12-14T21:59:43Z\n');
    expect(notes('t: !!timestamp 2001-12-14 21:59:43\n')).toEqual(['utc']);
    const back = parseToml(toToml('t: !!timestamp 2001-12-14 21:59:43\n'));
    expect(back.ok && (back.table.t as Date).getTime()).toBe(Date.UTC(2001, 11, 14, 21, 59, 43));
  });

  it('writes a timestamp that does not exist at the moment YAML reads it as, in UTC', () => {
    expect(toToml('t: !!timestamp 2001-02-30\n')).toBe('t = 2001-03-02T00:00:00Z\n');
    expect(notes('t: !!timestamp 2001-02-30\n')).toEqual(['utc']);
    expect(roundTrip('t: !!timestamp 2001-02-30\n')).toEqual({ t: '2001-03-02T00:00:00.000Z' });
  });

  it('expands aliases and merge keys', () => {
    expect(roundTrip('base: &b {x: 1, y: 2}\nother:\n  <<: *b\n  y: 3\nlist: [*b]\n')).toEqual({
      base: { x: 'int:1', y: 'int:2' },
      other: { x: 'int:1', y: 'int:3' },
      list: [{ x: 'int:1', y: 'int:2' }],
    });
  });

  it('keeps the timestamp text through aliases', () => {
    expect(toToml('a: &t !!timestamp 2001-12-14\nb: *t\n')).toBe('a = 2001-12-14\nb = 2001-12-14\n');
  });

  it('writes keys that are not strings as strings, with a note', () => {
    const text = '1: a\n1.5: b\ntrue: c\n~: d\n.inf: e\n[x, 1]: f\n{k: v}: g\n? !!timestamp 2001-12-14\n: h\n';
    expect(toToml(text)).toBe(
      '1 = "a"\n"1.5" = "b"\ntrue = "c"\nnull = "d"\ninf = "e"\n"[\\"x\\",1]" = "f"\n"{\\"k\\":\\"v\\"}" = "g"\n2001-12-14 = "h"\n',
    );
    expect(notes(text)).toEqual(['key']);
    expect(roundTrip('1: a\n[x, 1]: f\n')).toEqual({ 1: 'a', '["x",1]': 'f' });
  });

  it('keeps the last value, at the first place, when two keys become the same string', () => {
    expect(toToml('1: a\nb: 2\n"1": c\n')).toBe('1 = "c"\nb = 2\n');
    expect(notes('1: a\n"1": c\n')).toEqual(['key', 'same-key']);
    expect(toToml('1: a\nb: 2\n"1": ~\n')).toBe('b = 2\n');
  });

  it('writes binary as Base64 and sets as arrays, with notes', () => {
    expect(toToml('bin: !!binary aGVsbG8=\nset: !!set {a, b}\n')).toBe('bin = "aGVsbG8="\nset = ["a", "b"]\n');
    expect(notes('bin: !!binary aGVsbG8=\nset: !!set {a, b}\n')).toEqual(['binary', 'set']);
    expect(roundTrip('set: !!set {a, b}\n')).toEqual({ set: ['a', 'b'] });
  });

  it('reads YAML 1.1 booleans and numbers when asked', () => {
    expect(toToml('a: yes\nb: 0b101\nc: 1:30\nd: 017\n', undefined, '1.1')).toBe('a = true\nb = 5\nc = 90\nd = 15\n');
    expect(toToml('a: yes\n')).toBe('a = "yes"\n');
  });

  it('writes lists of mappings as arrays of tables and mixed lists as arrays', () => {
    expect(toToml('servers:\n  - name: a\n  - name: b\nmixed: [1, x, 1.5, true]\n')).toBe(
      'mixed = [1, "x", 1.5, true]\n\n[[servers]]\nname = "a"\n\n[[servers]]\nname = "b"\n',
    );
  });

  it('round-trips strings, with and without multi-line strings', () => {
    const text = 'text: |\n  line one\n  "quoted" \\ back\n  \ttab\nkey with space: "x\\ty"\nempty: ""\nemoji: "\\u00e9 \\U0001F600"\n';
    const expected = { text: 'line one\n"quoted" \\ back\n\ttab\n', 'key with space': 'x\ty', empty: '', emoji: '\u00e9 \u{1F600}' };
    expect(roundTrip(text)).toEqual(expected);
    expect(roundTrip(text, { multilineStrings: false })).toEqual(expected);
    expect(toToml(text)).toContain('text = """\nline one\n');
  });

  it('round-trips with small tables inline', () => {
    const text = 'point: {x: 1, y: 2.5}\nempty: {}\nnested:\n  a:\n    b: c\n';
    expect(toToml(text, { inlineSmallTables: true })).toBe(
      'point = { x = 1, y = 2.5 }\nempty = {}\n\n[nested]\na = { b = "c" }\n',
    );
    expect(roundTrip(text, { inlineSmallTables: true })).toEqual({
      point: { x: 'int:1', y: 2.5 },
      empty: {},
      nested: { a: { b: 'c' } },
    });
  });

  it('refuses a top level that is not a mapping', () => {
    for (const [text, what] of [
      ['- a\n', 'a list'],
      ['hello\n', 'a string'],
      ['42\n', 'a number'],
      ['~\n', 'null'],
      ['true\n', 'true'],
      ['!!set {a}\n', 'a set'],
    ]) {
      expect(convert(text)).toEqual({
        ok: false,
        message: `A TOML document is a table of keys and values, so the YAML must be a mapping (key: value) at the top, not ${what}.`,
      });
    }
  });

  it('refuses strings with half of a surrogate pair', () => {
    const result = convert('a: "\\uD800"\n');
    expect(result.ok).toBe(false);
  });

  it('refuses nesting deeper than MAX_DEPTH', () => {
    const deep = `a: ${'['.repeat(MAX_DEPTH + 1)}${']'.repeat(MAX_DEPTH + 1)}\n`;
    expect(convert(deep)).toEqual({
      ok: false,
      message: `The YAML is nested more than ${MAX_DEPTH} levels deep, which is too deep to write as TOML.`,
    });
  });

  it('refuses aliases that would expand too far', () => {
    const laughs = ['a: &a [x, x, x, x, x, x, x, x, x, x]'];
    for (let level = 1; level < 7; level++) {
      const previous = String.fromCharCode(96 + level);
      laughs.push(`${String.fromCharCode(97 + level)}: &${String.fromCharCode(97 + level)} [${Array(10).fill(`*${previous}`).join(', ')}]`);
    }
    expect(convert(`${laughs.join('\n')}\n`).ok).toBe(false);
  });
});

describe('floatText', () => {
  it('writes floats as TOML reads them', () => {
    expect([1, 1.5, -0, 0, 1e21, 1e-7, 5e-324, Infinity, -Infinity, NaN].map(floatText)).toEqual([
      '1.0',
      '1.5',
      '-0.0',
      '0.0',
      '1e+21',
      '1e-7',
      '5e-324',
      'inf',
      '-inf',
      'nan',
    ]);
  });
});

describe('fromSource', () => {
  it('reads the YAML timestamp forms', () => {
    expect(fromSource('2001-12-14')).toEqual({ text: '2001-12-14', utc: false });
    expect(fromSource('2001-1-2 3:04:05.')).toEqual({ text: '2001-01-02T03:04:05Z', utc: true });
    expect(fromSource('2001-12-14T21:59:43+0530')).toEqual({ text: '2001-12-14T21:59:43+05:30', utc: false });
    expect(fromSource('2000-02-29')).toEqual({ text: '2000-02-29', utc: false });
  });

  it('gives null for dates, times and offsets that do not exist', () => {
    for (const text of ['1900-02-29', '2001-13-01', '2001-12-14 24:00:00', '2001-12-14 23:59:60', '2001-12-14 12:00:00 +25', 'x', undefined]) {
      expect(fromSource(text)).toBeNull();
    }
  });
});
