import type { JsonNode, JsonObject } from '@/json/parse';

import { formatKey, type TomlNode, type TomlTableNode } from './stringify';

/**
 * The deepest nesting written as TOML. Printing recurses once per level, and much deeper input would run out of stack
 * on the device.
 */
export const MAX_DEPTH = 500;

/**
 * Something in the JSON that TOML has no way to say, so it was written another way.
 *
 * - `null`: TOML has no null, so object members whose value is `null` were left out. (A `null` in an array is refused
 *   instead, since leaving it out would move the items after it.)
 * - `big-number`: a number TOML cannot hold was written as a string with the same digits: an integer outside the
 *   64-bit range (-9223372036854775808 to 9223372036854775807), or a number too large for a float, such as `1e400`.
 */
export type TomlNote = 'null' | 'big-number';

export type FromJsonResult =
  | {
      ok: true;
      table: TomlTableNode;
      /** Each kind once, in the order first met. */
      notes: TomlNote[];
    }
  | { ok: false; message: string };

const INTEGER = /^-?[0-9]+$/;
const MIN_INTEGER = -(2n ** 63n);
const MAX_INTEGER = 2n ** 63n - 1n;

class Refusal extends Error {}

/**
 * A JSON value from `parseJson` as a TOML table, ready for `printToml`. The JSON must be an object.
 *
 * Keys keep their order, even keys that look like numbers. A key that appears twice keeps its first place and its last
 * value, as `JSON.parse` keeps the last value. Integers are written as they are, so they keep every digit up to 64 bits;
 * other numbers become floats written as in the JSON, so `1.0` stays a float and `1.50` keeps its zero. Strings stay
 * strings, even ones that look like dates. Arrays may mix types, as TOML 1.0 allows.
 */
export function jsonToToml(root: JsonNode): FromJsonResult {
  if (typeof root === 'string' || root.type === 'array') {
    return {
      ok: false,
      message: `A TOML document is a table of keys and values, so the JSON must be an object ({ ... }) at the top, not ${describe(root)}.`,
    };
  }
  const notes = new Set<TomlNote>();

  function convert(node: JsonNode, path: string, depth: number): TomlNode {
    if (typeof node === 'string') return scalar(node, path);
    if (depth >= MAX_DEPTH) {
      throw new Refusal(`The JSON is nested more than ${MAX_DEPTH} levels deep, which is too deep to write as TOML.`);
    }
    if (node.type === 'array') {
      return {
        type: 'array',
        items: node.values.map((value, index) => {
          const itemPath = `${path}[${index}]`;
          if (value === 'null') {
            throw new Refusal(
              `${itemPath} is null. TOML has no null, and leaving it out would move the items after it. Remove it or use another value.`,
            );
          }
          return convert(value, itemPath, depth + 1);
        }),
      };
    }
    return table(node, path, depth);
  }

  function table(object: JsonObject, path: string, depth: number): TomlTableNode {
    // A Map keeps the first place of a repeated key and takes its last value.
    const members = new Map<string, JsonNode>();
    object.keys.forEach((key, index) => members.set(JSON.parse(key) as string, object.values[index]));
    const result: TomlTableNode = { type: 'table', keys: [], values: [] };
    for (const [key, value] of members) {
      const keyPath = path === '' ? formatKey(key) : `${path}.${formatKey(key)}`;
      if (hasLoneSurrogate(key)) throw loneSurrogate(`The key ${keyPath.replace(/[\uD800-\uDFFF]/g, escapeCodeUnit)}`);
      if (value === 'null') {
        notes.add('null');
        continue;
      }
      result.keys.push(key);
      result.values.push(convert(value, keyPath, depth + 1));
    }
    return result;
  }

  function scalar(text: string, path: string): TomlNode {
    if (text.startsWith('"')) {
      const value = JSON.parse(text) as string;
      if (hasLoneSurrogate(value)) throw loneSurrogate(`The string at ${path}`);
      return { type: 'string', value };
    }
    if (text === 'true' || text === 'false') return { type: 'boolean', value: text === 'true' };
    if (INTEGER.test(text)) {
      const value = BigInt(text);
      if (value >= MIN_INTEGER && value <= MAX_INTEGER) return { type: 'integer', text };
    } else if (Number.isFinite(Number(text))) {
      // JSON's number syntax is a subset of TOML's float syntax.
      return { type: 'float', text };
    }
    notes.add('big-number');
    return { type: 'string', value: text };
  }

  try {
    return { ok: true, table: table(root, '', 0), notes: [...notes] };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { ok: false, message: error.message };
  }
}

function escapeCodeUnit(character: string): string {
  return `\\u${character.charCodeAt(0).toString(16).toUpperCase()}`;
}

function describe(node: JsonNode): string {
  if (typeof node !== 'string') return 'an array';
  if (node.startsWith('"')) return 'a string';
  if (node === 'null') return 'null';
  if (node === 'true' || node === 'false') return node;
  return 'a number';
}

function loneSurrogate(what: string): Refusal {
  return new Refusal(`${what} has half of a UTF-16 surrogate pair (a \\uD800 to \\uDFFF escape on its own), which TOML cannot hold.`);
}

/** Whether the text has half of a surrogate pair on its own, which is not a character. */
export function hasLoneSurrogate(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) index += 1;
      else return true;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}
