import { parseJson, type JsonNode } from '@/json/parse';

import { jsonToYamlValue, MAX_DEPTH } from './from-json';
import { parseYaml, type YamlVersion } from './parse';
import { valueToYaml, type ValueToYamlOptions } from './stringify';
import { yamlToJs } from './to-js';

function node(json: string): JsonNode {
  const parsed = parseJson(json);
  if (!parsed.ok || parsed.node === null) throw new Error('not JSON');
  return parsed.node;
}

function toYaml(json: string, options?: ValueToYamlOptions): string {
  const result = jsonToYamlValue(node(json));
  if (!result.ok) throw new Error(result.message);
  return valueToYaml(result.value, options);
}

/** JSON as plain values, with integers too large for a number as bigint, as `yamlToJs` gives them. */
function expected(json: string): unknown {
  return JSON.parse(json, (_key, value: unknown, context?: { source?: string }) => {
    const source = context?.source;
    if (typeof value === 'number' && source && /^-?[0-9]+$/.test(source) && !Number.isSafeInteger(Number(source))) {
      return BigInt(source);
    }
    return value;
  });
}

function readBack(yaml: string, version: YamlVersion = '1.2'): unknown {
  const parsed = parseYaml(yaml, { version });
  if (!parsed.ok) throw new Error(parsed.error.message);
  expect(parsed.documents).toHaveLength(1);
  const result = yamlToJs(parsed.documents[0]);
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

const SAMPLES: Record<string, string> = {
  'large integers': '{"id": 12345678901234567890123, "neg": -98765432109876543210, "safe": 9007199254740991}',
  numbers: '[0, 1.5, 2.50, 1.0, 1e3, 1e30, 1E-7, 1e400, 0.10000000000000000001, 3.14159265358979323846]',
  unicode: '{"caf\\u00e9": "na\\u00efve \\ud83d\\ude00", "\\u65e5\\u672c": "\\u0000\\u0007\\u001b\\u2028", "rtl": "\\u05e9\\u05dc\\u05d5\\u05dd"}',
  'empty strings and collections': '{"": "", "e": [], "o": {}, "n": null, "s": " ", "t": "\\t"}',
  'strings that look like numbers': '["12", "012", "0x1F", "0o17", "1_000", "1e3", ".5", "+1", "-0", ".inf", "-.Inf", ".nan", "1:30", "190:20:30.15", "1,000"]',
  'strings that look like booleans or null': '["true", "False", "yes", "No", "on", "OFF", "y", "n", "null", "Null", "~", ""]',
  'strings that look like dates': '["2001-12-14", "2001-12-14t21:59:43.10-05:00", "2001-12-14 21:59:43.10 -5", "12:30"]',
  'strings with YAML syntax': '["- a", "a: b", "# c", "&anchor", "*alias", "!tag", "%YAML", "---", "...", "[1]", "{a}", "a #b", "@x", "`x", "|", ">", "\'q\'", "\\"d\\"", "?", ":", "a:", "-"]',
  'multi-line strings': '["one\\ntwo", "trailing\\n", "two trailing\\n\\n", "\\nleading", "  indented\\nlines", "a\\r\\nb", "tab\\there\\n", "end  \\n", "x\\n  \\ny"]',
  'keys that need quoting': '{"1": "a", "true": "b", "null": 1, "yes": 2, "a: b": 3, "- x": 4, "multi\\nline": 5, "": 6}',
  'keys that look like numbers keep their order': '{"b": 1, "2": 2, "a": 3, "1": 4, "10": 5}',
  booleans: '[true, false, null]',
  'a single string': '"just text"',
  'a single number': '12345678901234567890',
};

describe('JSON to YAML and back', () => {
  for (const [name, json] of Object.entries(SAMPLES)) {
    it(`gives back the same data: ${name}`, () => {
      for (const options of [
        {},
        { indent: 4 },
        { shortFlow: true },
        { quoteYaml11: false },
        { indent: 4, shortFlow: true, quoteYaml11: false },
      ] as const) {
        expect(readBack(toYaml(json, options))).toEqual(expected(json));
      }
    });
  }

  it('gives back the same data through a YAML 1.1 reader when quoting for it', () => {
    for (const name of ['strings that look like numbers', 'strings that look like booleans or null', 'strings that look like dates', 'keys that need quoting']) {
      const json = SAMPLES[name];
      expect(readBack(toYaml(json), '1.1')).toEqual(expected(json));
    }
  });

  it('keeps the order of keys, even ones that look like numbers', () => {
    const yaml = toYaml(SAMPLES['keys that look like numbers keep their order']);
    expect(yaml).toBe('b: 1\n"2": 2\na: 3\n"1": 4\n"10": 5\n');
    const parsed = parseYaml(yaml);
    if (!parsed.ok) throw new Error(parsed.error.message);
    expect(parsed.documents[0].toJS({ mapAsMap: true })).toEqual(
      new Map<string, bigint>([['b', 1n], ['2', 2n], ['a', 3n], ['1', 4n], ['10', 5n]]),
    );
  });

  it('writes numbers as they were written', () => {
    expect(toYaml(SAMPLES.numbers)).toBe(
      '- 0\n- 1.5\n- 2.50\n- 1.0\n- 1e3\n- 1e30\n- 1E-7\n- 1e400\n- 0.10000000000000000001\n- 3.14159265358979323846\n',
    );
    // YAML has no negative zero integer, so -0 reads back as 0.
    expect(toYaml('[-0, -0.0]')).toBe('- -0\n- -0.0\n');
    expect(toYaml(SAMPLES['large integers'])).toBe(
      'id: 12345678901234567890123\nneg: -98765432109876543210\nsafe: 9007199254740991\n',
    );
  });

  it('writes a repeated key once, in its first place, with its last value', () => {
    expect(toYaml('{"a": 1, "b": 2, "a": 3}')).toBe('a: 3\nb: 2\n');
  });

  it('gives back the same data from deep nesting', () => {
    const depth = MAX_DEPTH - 1;
    const json = '{"a": '.repeat(depth) + '[1, "x"]' + '}'.repeat(depth);
    for (const options of [{}, { indent: 4, shortFlow: true }] as const) {
      expect(readBack(toYaml(json, options))).toEqual(expected(json));
    }
    const arrays = '['.repeat(depth) + '"deep"' + ']'.repeat(depth);
    expect(readBack(toYaml(arrays))).toEqual(expected(arrays));
  });

  it('refuses nesting deeper than it can print', () => {
    const json = '['.repeat(MAX_DEPTH + 1) + ']'.repeat(MAX_DEPTH + 1);
    expect(jsonToYamlValue(node(json))).toEqual({
      ok: false,
      message: `The JSON is nested more than ${MAX_DEPTH} levels deep, which is too deep to write as YAML.`,
    });
    const fits = '['.repeat(MAX_DEPTH) + ']'.repeat(MAX_DEPTH);
    expect(jsonToYamlValue(node(fits)).ok).toBe(true);
  });
});
