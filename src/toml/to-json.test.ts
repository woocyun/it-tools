import { printJson } from '@/json/print';

import { parseToml } from './parse';
import { tomlToJson } from './to-json';

function convert(text: string) {
  const parsed = parseToml(text);
  if (!parsed.ok) throw new Error(parsed.error.message);
  const { node, notes } = tomlToJson(parsed.table);
  return { json: printJson(node, { indent: '2', sortKeys: false }), notes };
}

describe('tomlToJson', () => {
  it('keeps integers and floats apart', () => {
    expect(convert('a = 1\nb = 1.0\nc = -0.0\nd = 1e21\ne = 0.1\nf = 9223372036854775807\ng = 0xff')).toEqual({
      json: '{\n  "a": 1,\n  "b": 1.0,\n  "c": -0.0,\n  "d": 1e+21,\n  "e": 0.1,\n  "f": 9223372036854775807,\n  "g": 255\n}',
      notes: [],
    });
  });

  it('writes dates and non-finite floats as strings, with notes', () => {
    expect(convert('a = inf\nb = -inf\nc = nan\nd = 1979-05-27\ne = 07:32:00\nf = 1979-05-27T07:32:00Z')).toEqual({
      json:
        '{\n  "a": "inf",\n  "b": "-inf",\n  "c": "nan",\n  "d": "1979-05-27",\n  "e": "07:32:00.000",\n' +
        '  "f": "1979-05-27T07:32:00.000Z"\n}',
      notes: ['not-finite', 'date'],
    });
  });

  it('converts tables and arrays of tables', () => {
    expect(convert('x = [1, "a"]\n[[t]]\nn = 1\n[[t]]\n[s]\nk = true')).toEqual({
      json: '{\n  "x": [\n    1,\n    "a"\n  ],\n  "t": [\n    {\n      "n": 1\n    },\n    {}\n  ],\n  "s": {\n    "k": true\n  }\n}',
      notes: [],
    });
  });
});
