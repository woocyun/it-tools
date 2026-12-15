import { parseToml } from './parse';

describe('parseToml', () => {
  it('reads integers as bigint and floats as numbers', () => {
    const result = parseToml('a = 1\nb = 1.0\nc = 9223372036854775807\nd = inf\n[t]\ne = "x"');
    expect(result).toEqual({ ok: true, table: { a: 1n, b: 1, c: 9223372036854775807n, d: Infinity, t: { e: 'x' } } });
  });

  it('reads dates as dates with their TOML text', () => {
    const result = parseToml('day = 1979-05-27\nat = 1979-05-27T00:32:00-07:00');
    if (!result.ok) throw new Error(result.error.message);
    expect(result.table.day).toBeInstanceOf(Date);
    expect((result.table.day as Date).toISOString()).toBe('1979-05-27');
    expect((result.table.at as Date).toISOString()).toBe('1979-05-27T00:32:00.000-07:00');
  });

  it('gives the line and column of an error as a sentence', () => {
    expect(parseToml('a = 1\na = 2')).toEqual({
      ok: false,
      error: { message: 'Trying to redefine an already defined table or value.', line: 2, column: 1 },
    });
    expect(parseToml('x = ')).toEqual({ ok: false, error: { message: 'Invalid value.', line: 1, column: 5 } });
  });
});
