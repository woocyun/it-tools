import { bytesToBase64 } from '@/encoding/base64';
import type { JsonNode, JsonObject } from '@/json/parse';

/**
 * Something about a YAML value that JSON has no way to say, so it was written another way.
 *
 * - `key`: a mapping key that is not a string (a number, `true`, `null`, a date, a list or a mapping) became a string.
 *   Scalars are written as they are in JSON (`1`, `true`, `null`); a list or mapping as its JSON on one line.
 * - `same-key`: two keys became the same string, such as `1` and `"1"`. The last value is kept, where the first was.
 * - `timestamp`: a timestamp became an ISO 8601 string in UTC, such as `"2001-12-14T00:00:00.000Z"`.
 * - `binary`: a `!!binary` value became a Base64 string, with no line breaks.
 * - `not-finite`: `.inf`, `-.inf` and `.nan` became the strings `".inf"`, `"-.inf"` and `".nan"`.
 * - `set`: a `!!set` became an array of its members.
 */
export type JsonNote = 'key' | 'same-key' | 'timestamp' | 'binary' | 'not-finite' | 'set';

export type JsonMapping = {
  node: JsonNode;
  /** Each kind once, in the order first met. */
  notes: JsonNote[];
};

/**
 * A value from `yamlToJs(document, { mapAsMap: true })` as a JSON node, ready for `printJson`.
 *
 * Integers keep every digit, whether they are a `number` or a `bigint`. Other numbers are written as the shortest
 * text that reads back as the same double, so `1.50` becomes `1.5` and `0x1F` becomes `31`. `-0` stays `-0`.
 * Mappings keep the order of their keys; `!!omap` and `!!pairs` read as mappings and lists of mappings.
 *
 * The value must not be circular: `yamlToJs` refuses those.
 */
export function jsToJson(value: unknown): JsonMapping {
  const notes = new Set<JsonNote>();
  const node = convert(value, notes);
  return { node, notes: [...notes] };
}

function convert(value: unknown, notes: Set<JsonNote>): JsonNode {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number') {
    if (Number.isFinite(value)) return numberText(value);
    notes.add('not-finite');
    return JSON.stringify(Number.isNaN(value) ? '.nan' : value > 0 ? '.inf' : '-.inf');
  }
  if (value instanceof Date) {
    notes.add('timestamp');
    return JSON.stringify(dateText(value));
  }
  if (value instanceof Uint8Array) {
    notes.add('binary');
    return JSON.stringify(bytesToBase64(value));
  }
  if (Array.isArray(value)) return { type: 'array', values: value.map((item) => convert(item, notes)) };
  if (value instanceof Set) {
    notes.add('set');
    return { type: 'array', values: [...value].map((item) => convert(item, notes)) };
  }
  if (value instanceof Map) return object([...value.entries()], notes);
  if (typeof value === 'object') return object(Object.entries(value), notes);
  // Functions and symbols cannot come from YAML.
  return JSON.stringify(String(value));
}

function object(entries: [unknown, unknown][], notes: Set<JsonNote>): JsonObject {
  const result: JsonObject = { type: 'object', keys: [], values: [] };
  const positions = new Map<string, number>();
  for (const [key, item] of entries) {
    const name = JSON.stringify(keyText(key, notes));
    const value = convert(item, notes);
    const position = positions.get(name);
    if (position === undefined) {
      positions.set(name, result.keys.length);
      result.keys.push(name);
      result.values.push(value);
    } else {
      notes.add('same-key');
      result.values[position] = value;
    }
  }
  return result;
}

function keyText(key: unknown, notes: Set<JsonNote>): string {
  if (typeof key === 'string') return key;
  notes.add('key');
  const node = convert(key, notes);
  if (typeof node !== 'string') return compact(node);
  // A timestamp, Base64 or `.inf` key loses its quotes; `1`, `true` and `null` are written as they are.
  return node.startsWith('"') ? (JSON.parse(node) as string) : node;
}

/** A node on one line with no spaces, as `printJson` writes it minified. Keys are never deep enough to need a stack. */
function compact(node: JsonNode): string {
  if (typeof node === 'string') return node;
  if (node.type === 'array') return `[${node.values.map(compact).join(',')}]`;
  return `{${node.keys.map((key, index) => `${key}:${compact(node.values[index])}`).join(',')}}`;
}

function numberText(value: number): string {
  return Object.is(value, -0) ? '-0' : JSON.stringify(value);
}

function dateText(date: Date): string {
  return Number.isNaN(date.getTime()) ? 'Invalid Date' : date.toISOString();
}
