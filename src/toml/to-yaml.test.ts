import { readLayout } from './layout';
import { parseToml } from './parse';
import { floatText, tomlToYaml } from './to-yaml';
import { valueToYaml } from '@/yaml/stringify';

function convert(text: string, quoteYaml11 = true) {
  const parsed = parseToml(text);
  if (!parsed.ok) throw new Error(parsed.error.message);
  const result = tomlToYaml(parsed.table, readLayout(text, parsed.table));
  if (!result.ok) throw new Error(result.message);
  return { yaml: valueToYaml(result.value, { quoteYaml11 }), notes: result.notes };
}

describe('tomlToYaml', () => {
  it('keeps the order of keys, every digit of integers and floats as floats', () => {
    expect(convert('2 = "b"\n1 = "a"\nbig = -9223372036854775808\nhex = 0xff\nf = 1.0\nz = -0.0\ne = 1e21\nx = 6.626e-34\n')).toEqual({
      yaml: '"2": b\n"1": a\nbig: -9223372036854775808\nhex: 255\nf: 1.0\nz: -0.0\ne: 1.0e+21\nx: 6.626e-34\n',
      notes: [],
    });
  });

  it('writes inf and nan as YAML writes them', () => {
    expect(convert('a = inf\nb = -inf\nc = nan\n').yaml).toBe('a: .inf\nb: -.inf\nc: .nan\n');
  });

  it('writes offset date-times and local dates as timestamps, and other dates and times as strings', () => {
    const text = 'a = 1979-05-27t07:32:00.999999-08:00\nb = 1979-05-27 07:32:00Z\nc = 1979-05-27\nd = 1979-05-27T07:32:00\ne = 07:32:00\n';
    expect(convert(text, false)).toEqual({
      yaml:
        'a: !!timestamp 1979-05-27T07:32:00.999999-08:00\nb: !!timestamp 1979-05-27 07:32:00Z\nc: !!timestamp 1979-05-27\n' +
        'd: 1979-05-27T07:32:00\ne: 07:32:00\n',
      notes: ['local-time'],
    });
    expect(convert(text).yaml).toContain('e: "07:32:00"\n');
  });

  it('writes tables as mappings and arrays of tables as lists', () => {
    expect(convert('[a.b]\nc = [1, { d = 2 }]\n[[p]]\nn = 1\n[[p]]\n').yaml).toBe(
      'a:\n  b:\n    c:\n      - 1\n      - d: 2\np:\n  - "n": 1\n  - {}\n',
    );
  });

  it('refuses a document nested too deep', () => {
    let value: unknown = {};
    for (let i = 0; i < 600; i++) value = { a: value };
    expect(tomlToYaml(value as object)).toMatchObject({ ok: false });
  });
});

describe('floatText', () => {
  it('always has a point', () => {
    expect([1, 1.5, -0, 1e21, 1e-7, 1.5e300].map(floatText)).toEqual(['1.0', '1.5', '-0.0', '1.0e+21', '1.0e-7', '1.5e+300']);
  });
});
