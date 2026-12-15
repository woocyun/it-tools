import { parseJson } from './parse';

/** The error for invalid JSON, as the screen shows it. */
function errorIn(text: string): string | null {
  const result = parseJson(text);
  if (result.ok) return null;
  const { line, column, message } = result.error;
  return `${line}:${column} ${message}`;
}

describe('parseJson', () => {
  it('finds nothing in blank text', () => {
    expect(parseJson('')).toEqual({ ok: true, node: null });
    expect(parseJson(' \t\r\n ')).toEqual({ ok: true, node: null });
  });

  it('keeps the source text of values', () => {
    for (const source of ['0', '-0', '1.0', '1E+2', '12345678901234567890', '""', '"\\u00e9 \\/"', 'true', 'false', 'null']) {
      expect(parseJson(` ${source}\n`)).toEqual({ ok: true, node: source });
    }
  });

  it('keeps keys in order, repeated ones included', () => {
    expect(parseJson('{"10": 1, "2": [], "10": {}, "__proto__": "x"}')).toEqual({
      ok: true,
      node: {
        type: 'object',
        keys: ['"10"', '"2"', '"10"', '"__proto__"'],
        values: ['1', { type: 'array', values: [] }, { type: 'object', keys: [], values: [] }, '"x"'],
      },
    });
  });

  it('ignores a byte order mark', () => {
    expect(parseJson('\ufeff1')).toEqual({ ok: true, node: '1' });
    expect(errorIn('\ufeffx')).toBe('1:1 "x" is not a JSON value.');
  });

  it('accepts and rejects the same texts as JSON.parse', () => {
    const texts = [
      '[1,2]', '[1 2]', '[1,]', '[,1]', '[,]', '[1,,2]', '[', ']', '{', '}', '[}', '{]', '[1}', '{"a":1]',
      '{"a"}', '{"a":}', '{"a":1,}', '{:1}', '{1:1}', '{"a" 1}', '{"a":1 "b":2}', '{"a":{"b":[{}]}}', '1 2', '{}{}', '[]]',
      '01', '-', '-01', '+1', '.5', '1.', '1.5', '1e', '1e+', '1e5', '1E-5', '1.e5', '0x1', '1_000', 'Infinity', 'NaN',
      'tru', 'truex', 'True', 'nul', 'undefined', 'true', '"', '"a', '"a"b', '"\\"', '"\\x"', '"\\u12g4"', '"\\u1234"',
      '"a\tb"', '"a\nb"', '"\u0000"', '"\u007f\u2028"', "'a'", '/**/1', '1//', '\u00a01', '\v1', '"\ud83d"', '"😀"',
    ];
    for (const text of texts) {
      let valid = true;
      try {
        JSON.parse(text);
      } catch {
        valid = false;
      }
      expect([text, parseJson(text).ok]).toEqual([text, valid]);
    }
  });

  it('reads deeply nested input', () => {
    const depth = 200_000;
    expect(parseJson('['.repeat(depth) + ']'.repeat(depth)).ok).toBe(true);
    expect(parseJson('{"a":'.repeat(depth) + '1' + '}'.repeat(depth)).ok).toBe(true);
    expect(errorIn('['.repeat(depth))).toBe(`1:${depth} This "[" is not closed.`);
  });

  describe('errors', () => {
    it('counts lines and columns from 1', () => {
      expect(errorIn('{\n  "a": 1,\n  "b" 2\n}')).toBe('3:7 Expected a colon after the key, not "2".');
      expect(errorIn('[\r\n1,\r\n\r\nx]')).toBe('4:1 "x" is not a JSON value.');
      expect(errorIn('[\rx]')).toBe('2:1 "x" is not a JSON value.');
    });

    it('counts an emoji as one column', () => {
      expect(errorIn('["😀" 1]')).toBe('1:6 Expected a comma or "]", not "1".');
    });

    it('points at what is never closed', () => {
      expect(errorIn('{"a": [1, 2')).toBe('1:7 This "[" is not closed.');
      expect(errorIn('{"a": [1, 2],')).toBe('1:1 This "{" is not closed.');
      expect(errorIn('{"a":')).toBe('1:1 This "{" is not closed.');
      expect(errorIn('["a')).toBe('1:2 This string is not closed.');
      expect(errorIn('["a,\n"b"]')).toBe('1:2 This string is not closed on the line it starts on.');
    });

    it('names what is missing', () => {
      expect(errorIn('[1 2]')).toBe('1:4 Expected a comma or "]", not "2".');
      expect(errorIn('{"a": 1 "b": 2}')).toBe('1:9 Expected a comma or "}", not a string.');
      expect(errorIn('{"a": }')).toBe('1:7 Expected a value, not "}".');
      expect(errorIn('{,}')).toBe('1:2 Expected a key in double quotes, not ",".');
      expect(errorIn('{} {}')).toBe('1:4 There is more text after the end of the JSON.');
    });

    it('explains common mistakes', () => {
      expect(errorIn('[1,\n2,\n]')).toBe('2:2 There is an extra comma before "]".');
      expect(errorIn('{"a": 1, }')).toBe('1:8 There is an extra comma before "}".');
      expect(errorIn('{a: 1}')).toBe('1:2 Object keys need double quotes.');
      expect(errorIn("['a']")).toBe('1:2 Strings need double quotes, not single quotes.');
      expect(errorIn('{\u201ca\u201d: 1}')).toBe('1:2 Strings need straight double quotes, not curly ones.');
      expect(errorIn('[1, // one\n2]')).toBe('1:5 JSON cannot have comments.');
      expect(errorIn('True')).toBe('1:1 "True" is not a JSON value.');
      expect(errorIn('[01]')).toBe('1:2 "01" is not a valid number.');
      expect(errorIn('[.5]')).toBe('1:2 ".5" is not a valid number.');
      expect(errorIn('"C:\\dir"')).toBe('1:4 "\\d" is not a valid escape. A backslash must be written as \\\\.');
      expect(errorIn('"\\u12"')).toBe('1:2 "\\u" needs four hex digits after it.');
      expect(errorIn('"a\tb"')).toBe('1:3 A tab in a string must be written as \\t.');
      expect(errorIn('"\u0000"')).toBe('1:2 The control character U+0000 in a string must be written as \\u0000.');
    });

    it('gives the code of a character that cannot be seen', () => {
      expect(errorIn('[\u00a01]')).toBe('1:2 Expected a value, not the invisible character U+00A0.');
    });

    it('cuts a long word short', () => {
      expect(errorIn('x'.repeat(100_000))).toBe(`1:1 "${'x'.repeat(20)}…" is not a JSON value.`);
    });
  });
});
