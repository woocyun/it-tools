import { Scalar } from 'yaml';

import type { JsonNode } from '@/json/parse';

/**
 * The deepest nesting written as YAML. Printing YAML recurses once per level, and much deeper input would run out of
 * stack on the device.
 */
export const MAX_DEPTH = 500;

export type FromJsonResult = { ok: true; value: unknown } | { ok: false; message: string };

const INTEGER = /^-?[0-9]+$/;

/**
 * A JSON value from `parseJson` as a value for `valueToYaml`.
 *
 * Objects become `Map`s, so keys keep their order, even keys that look like numbers. A key that appears twice keeps
 * its first place and its last value, as `JSON.parse` keeps the last value. Numbers become scalars that print as they
 * were written, so `1.50` and `12345678901234567890` keep every digit; integers too large for a `number` are `bigint`.
 */
export function jsonToYamlValue(root: JsonNode): FromJsonResult {
  let tooDeep = false;

  function convert(node: JsonNode, depth: number): unknown {
    if (typeof node === 'string') return scalar(node);
    if (depth >= MAX_DEPTH) {
      tooDeep = true;
      return null;
    }
    if (node.type === 'array') {
      const items: unknown[] = [];
      for (const value of node.values) {
        items.push(convert(value, depth + 1));
        if (tooDeep) return null;
      }
      return items;
    }
    const map = new Map<string, unknown>();
    for (let index = 0; index < node.values.length; index++) {
      map.set(JSON.parse(node.keys[index]) as string, convert(node.values[index], depth + 1));
      if (tooDeep) return null;
    }
    return map;
  }

  const value = convert(root, 0);
  if (tooDeep) {
    return { ok: false, message: `The JSON is nested more than ${MAX_DEPTH} levels deep, which is too deep to write as YAML.` };
  }
  return { ok: true, value };
}

/** A string, `true`, `false`, `null` or a number, from its JSON text. */
function scalar(text: string): unknown {
  if (text.startsWith('"')) return JSON.parse(text) as string;
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null') return null;
  const number = Number(text);
  const value = INTEGER.test(text) && !Number.isSafeInteger(number) ? BigInt(text) : number;
  const node = new Scalar(value);
  node.source = text;
  return node;
}
