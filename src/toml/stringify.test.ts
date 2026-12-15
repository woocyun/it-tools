import { basicString, formatKey, multilineString, printToml, type TomlNode, type TomlTableNode } from './stringify';

function table(entries: Record<string, TomlNode> | [string, TomlNode][]): TomlTableNode {
  const pairs = Array.isArray(entries) ? entries : Object.entries(entries);
  return { type: 'table', keys: pairs.map(([key]) => key), values: pairs.map(([, value]) => value) };
}
const int = (text: string): TomlNode => ({ type: 'integer', text });
const str = (value: string): TomlNode => ({ type: 'string', value });
const arr = (...items: TomlNode[]): TomlNode => ({ type: 'array', items });

describe('printToml', () => {
  it('prints nothing for an empty table', () => {
    expect(printToml(table({}))).toBe('');
  });

  it('puts values before sections and keeps key order', () => {
    const root = table([
      ['2', int('2')],
      ['server', table({ host: str('localhost'), port: int('8080') })],
      ['1', int('1')],
      ['ratio', { type: 'float', text: '1.0' }],
      ['on', { type: 'boolean', value: true }],
      ['when', { type: 'datetime', text: '1979-05-27' }],
    ]);
    expect(printToml(root)).toBe(
      '2 = 2\n1 = 1\nratio = 1.0\non = true\nwhen = 1979-05-27\n\n[server]\nhost = "localhost"\nport = 8080\n',
    );
  });

  it('writes arrays of tables, nested sections and empty tables', () => {
    const root = table({
      fruits: arr(
        table({ name: str('apple'), physical: table({ color: str('red') }), varieties: arr(table({ name: str('fuji') })) }),
        table({}),
      ),
      empty: table({}),
      only: table({ inner: table({ x: int('1') }) }),
    });
    expect(printToml(root)).toBe(
      [
        '[[fruits]]\nname = "apple"',
        '[fruits.physical]\ncolor = "red"',
        '[[fruits.varieties]]\nname = "fuji"',
        '[[fruits]]',
        '[empty]',
        '[only.inner]\nx = 1',
      ].join('\n\n') + '\n',
    );
  });

  it('writes mixed arrays and arrays of arrays inline', () => {
    const root = table({ mixed: arr(int('1'), str('a'), table({ x: int('1') })), nested: arr(arr(table({}))), none: arr() });
    expect(printToml(root)).toBe('mixed = [1, "a", { x = 1 }]\nnested = [[{}]]\nnone = []\n');
  });

  it('puts each item of a long array on its own line', () => {
    const words = Array.from({ length: 12 }, (_, index) => str(`word${index}`));
    expect(printToml(table({ words: arr(...words) }))).toBe(
      `words = [\n${words.map((_, index) => `  "word${index}",\n`).join('')}]\n`,
    );
  });

  it('writes small tables inline when asked', () => {
    const root = table({
      point: table({ x: int('1'), y: int('2'), tags: arr(str('a')) }),
      empty: table({}),
      big: table({ text: str('x'.repeat(60)) }),
      deep: table({ inner: table({}) }),
      list: arr(table({ a: int('1') })),
    });
    expect(printToml(root, { inlineSmallTables: true })).toBe(
      [
        'point = { x = 1, y = 2, tags = ["a"] }\nempty = {}',
        `[big]\ntext = "${'x'.repeat(60)}"`,
        '[deep]\ninner = {}',
        '[[list]]\na = 1',
      ].join('\n\n') + '\n',
    );
  });

  it('writes strings with line breaks on several lines unless asked not to', () => {
    const root = table({ text: str('one\ntwo'), list: arr(str('a\nb')) });
    expect(printToml(root)).toBe('text = """\none\ntwo"""\nlist = ["a\\nb"]\n');
    expect(printToml(root, { multilineStrings: false })).toBe('text = "one\\ntwo"\nlist = ["a\\nb"]\n');
  });
});

describe('formatKey', () => {
  it('quotes keys that are not bare', () => {
    expect(formatKey('a-b_C9')).toBe('a-b_C9');
    expect(formatKey('')).toBe('""');
    expect(formatKey('a.b')).toBe('"a.b"');
    expect(formatKey('caf\u00e9')).toBe('"caf\u00e9"');
    expect(formatKey('say "hi"')).toBe('"say \\"hi\\""');
  });
});

describe('basicString', () => {
  it('escapes quotes, backslashes and control characters', () => {
    expect(basicString('a"b\\c\t\n\r\b\f\u0000\u001f\u007f\u00e9\u{1f600}')).toBe(
      '"a\\"b\\\\c\\t\\n\\r\\b\\f\\u0000\\u001F\\u007F\u00e9\u{1f600}"',
    );
  });
});

describe('multilineString', () => {
  it('keeps line feeds and tabs and escapes the rest', () => {
    expect(multilineString('a\n\tb\r\nc\\')).toBe('"""\na\n\tb\\r\nc\\\\"""');
  });

  it('never writes three quotes in a row or a quote at the end', () => {
    expect(multilineString('x\n"""""')).toBe('"""\nx\n""\\""\\""""');
    expect(multilineString('x\n"')).toBe('"""\nx\n\\""""');
  });

  it('keeps a line break at the start', () => {
    expect(multilineString('\nx')).toBe('"""\n\nx"""');
  });
});
