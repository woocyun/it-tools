import { printJson } from '@/json/print';

import { readLayout } from './layout';
import { parseToml } from './parse';
import { tomlToJson } from './to-json';

function convert(text: string) {
  const parsed = parseToml(text);
  if (!parsed.ok) throw new Error(parsed.error.message);
  const { node } = tomlToJson(parsed.table, readLayout(text, parsed.table));
  return printJson(node, { indent: null, sortKeys: false });
}

describe('readLayout', () => {
  it('keeps keys that look like integers in the order of the text', () => {
    expect(convert('b = 1\n10 = 2\n2 = 3\na = 4')).toBe('{"b":1,"10":2,"2":3,"a":4}');
  });

  it('follows dotted keys, quoted keys and headers', () => {
    const text = [
      'z.2 = 1',
      'z.1 = 2',
      '"3" = 3',
      "'1' = 4",
      '"\\u0032\\x30" = 5',
      '[t . "9"]',
      'x = 1',
      '[t."1"]',
      'y = 2',
      '[t.0]',
    ].join('\n');
    expect(convert(text)).toBe('{"z":{"2":1,"1":2},"3":3,"1":4,"20":5,"t":{"9":{"x":1},"1":{"y":2},"0":{}}}');
  });

  it('follows arrays of tables, sub-tables of their items and inline tables', () => {
    const text = [
      '[[p]]',
      '2 = "a"',
      '1 = "b"',
      '[p.9]',
      '5 = 1',
      '4 = 2',
      '[[p]]',
      '3 = { 9 = 1, 8 = { 7 = [ { 6 = 1, 5 = 2 } ] } }',
      '[[p.q]]',
      '2 = 0',
      '1 = 0',
    ].join('\n');
    expect(convert(text)).toBe(
      '{"p":[{"2":"a","1":"b","9":{"5":1,"4":2}},{"3":{"9":1,"8":{"7":[{"6":1,"5":2}]}},"q":[{"2":0,"1":0}]}]}',
    );
  });

  it('skips strings, comments and multi-line values that look like keys', () => {
    const text = [
      '# 1 = 0',
      's = """',
      '2 = "x" ""\\""""',
      "m = '''",
      "[3] ''''' # x",
      '9 = [ # 1 = 2',
      '  "]", \'[\', [1, 2],',
      '  {1 = "}", 0 = 1}, # end',
      ']',
      '8 = 1 # 0 = 1',
    ].join('\r\n');
    const parsed = parseToml(text);
    if (!parsed.ok) throw new Error(parsed.error.message);
    const layout = readLayout(text, parsed.table);
    expect(layout.keys(parsed.table)).toEqual(['s', 'm', '9', '8']);
    const inline = (parsed.table['9'] as unknown[])[3] as object;
    expect(layout.keys(inline)).toEqual(['1', '0']);
    expect(parsed.table.m).toBe("[3] ''");
  });

  it('gives dates and times as written', () => {
    const text = 'a = 07:32:00\nb = 1979-05-27 07:32:00.999999-07:00 # c\nc = [1979-05-27T07:32:00Z, 1979-05-27]\n';
    expect(convert(text)).toBe(
      '{"a":"07:32:00","b":"1979-05-27 07:32:00.999999-07:00","c":["1979-05-27T07:32:00Z","1979-05-27"]}',
    );
  });

  it('falls back to the order of the parsed object when the text does not match', () => {
    const parsed = parseToml('2 = 1\n1 = 2');
    if (!parsed.ok) throw new Error(parsed.error.message);
    expect(readLayout('x = 1', parsed.table).keys(parsed.table)).toEqual(['1', '2']);
    expect(readLayout('2 = 1\n1 = 2', parsed.table).keys(parsed.table)).toEqual(['2', '1']);
  });
});
