import { parseJson } from './parse';
import { MAX_INDENTED_LENGTH, printJson, type PrintOptions } from './print';

function format(text: string, options: Partial<PrintOptions> = {}): string | null {
  const result = parseJson(text);
  if (!result.ok || result.node === null) throw new Error('The test input is not JSON');
  return printJson(result.node, { indent: '2', sortKeys: false, ...options });
}

const minify = (text: string) => format(text, { indent: null });

describe('printJson', () => {
  it('matches JSON.stringify when there is nothing to lose', () => {
    const value = { a: [1, 'two', { b: null }], c: { d: {}, e: [] }, f: [[true], [[]]], 'g h': -1.5 };
    const text = JSON.stringify(value);
    expect(format(text)).toBe(JSON.stringify(value, null, 2));
    expect(format(text, { indent: '4' })).toBe(JSON.stringify(value, null, 4));
    expect(format(text, { indent: 'tab' })).toBe(JSON.stringify(value, null, '\t'));
    expect(minify(JSON.stringify(value, null, 2))).toBe(text);
  });

  it('prints a lone value', () => {
    for (const source of ['1.0', '"a  b"', 'null', '[]', '{}']) {
      expect(format(` ${source} `)).toBe(source);
      expect(minify(` ${source} `)).toBe(source);
    }
    expect(format('[ \n ]')).toBe('[]');
  });

  it('changes nothing but whitespace', () => {
    const text =
      '{"big":12345678901234567890,"exact":1.0,"tiny":1E-400,"zero":-0,"escaped":"\\u00e9\\/\\ud83d","10":1,"2":2,"2":3,"__proto__":{"a":1}}';
    const pretty = format(text) ?? '';
    expect(pretty).toBe(
      '{\n  "big": 12345678901234567890,\n  "exact": 1.0,\n  "tiny": 1E-400,\n  "zero": -0,\n  "escaped": "\\u00e9\\/\\ud83d",\n  "10": 1,\n  "2": 2,\n  "2": 3,\n  "__proto__": {\n    "a": 1\n  }\n}',
    );
    expect(minify(pretty)).toBe(text);
  });

  describe('with sorted keys', () => {
    const sort = (text: string) => format(text, { indent: null, sortKeys: true });

    it('sorts the keys of every object and leaves arrays alone', () => {
      expect(sort('{"b":[3,1,{"d":1,"c":2}],"a":{"z":1,"y":2}}')).toBe('{"a":{"y":2,"z":1},"b":[3,1,{"c":2,"d":1}]}');
    });

    it('sorts by character code', () => {
      expect(sort('{"b":1,"é":2,"B":3,"2":4,"10":5,"":6}')).toBe('{"":6,"10":5,"2":4,"B":3,"b":1,"é":2}');
    });

    it('keeps repeated keys in the order they were in', () => {
      expect(sort('{"b":1,"a":2,"b":3,"a":4}')).toBe('{"a":2,"a":4,"b":1,"b":3}');
    });

    it('compares what escaped keys stand for, and keeps the escapes', () => {
      expect(sort('{"b":1,"\\u0061":2}')).toBe('{"\\u0061":2,"b":1}');
    });
  });

  it('minifies deeply nested input', () => {
    const text = '[{"a":'.repeat(100_000) + '1' + '}]'.repeat(100_000);
    expect(minify(text)).toBe(text);
    expect(format(text, { indent: null, sortKeys: true })).toBe(text);
  });

  it('does not indent past the longest allowed result', () => {
    const nested = (depth: number) => '['.repeat(depth) + ']'.repeat(depth);
    const longest = JSON.stringify(JSON.parse(nested(2_000)), null, 2);
    expect(longest.length).toBeLessThan(MAX_INDENTED_LENGTH);
    expect(format(nested(2_000)) === longest).toBe(true);
    expect(format(nested(20_000))).toBeNull();
    expect(format('[' + '1,'.repeat(MAX_INDENTED_LENGTH / 4) + '1]')).toBeNull();
  });
});
