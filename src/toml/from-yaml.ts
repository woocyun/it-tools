import { visit, type Document } from 'yaml';

import { bytesToBase64 } from '@/encoding/base64';
import { printJson } from '@/json/print';
import { yamlToJs } from '@/yaml/to-js';
import { jsToJson } from '@/yaml/to-json';

import { hasLoneSurrogate, MAX_DEPTH } from './from-json';
import { formatKey, type TomlNode, type TomlTableNode } from './stringify';

/**
 * Something in the YAML that TOML has no way to say, so it was written another way.
 *
 * - `null`: TOML has no null, so keys whose value is null were left out. (A null in a list is refused instead, since
 *   leaving it out would move the items after it.)
 * - `big-number`: an integer outside the 64-bit range (-9223372036854775808 to 9223372036854775807) was written as a
 *   string with the same digits.
 * - `utc`: a timestamp with no time zone, which YAML reads as UTC, was written with `Z`. So was one whose date or time
 *   does not exist, such as `2001-02-30`, at the moment YAML reads it as.
 * - `key`: a key that is not a string (a number, `true`, `null`, a timestamp, a list or a mapping) became a string.
 *   Scalars are written as their TOML value (`1`, `1.5`, `true`, `inf`, `2001-12-14`), `null` as `null`, and lists and
 *   mappings as their JSON on one line.
 * - `same-key`: two keys became the same string, such as `1` and `"1"`. The last value is kept, where the first was.
 * - `binary`: a `!!binary` value became a Base64 string, with no line breaks.
 * - `set`: a `!!set` became an array of its members.
 */
export type YamlTomlNote = 'null' | 'big-number' | 'utc' | 'key' | 'same-key' | 'binary' | 'set';

export type FromYamlResult =
  | {
      ok: true;
      table: TomlTableNode;
      /** Each kind once, in the order first met. */
      notes: YamlTomlNote[];
    }
  | { ok: false; message: string };

const MIN_INTEGER = -(2n ** 63n);
const MAX_INTEGER = 2n ** 63n - 1n;

/** The YAML 1.1 timestamp forms, which YAML 1.2 also reads with an explicit `!!timestamp` tag. */
const TIMESTAMP =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:(?:[Tt]|[ \t]+)(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d*))?(?:[ \t]*(Z|[-+]\d{1,2}(?::?\d{2})?))?)?$/;

class Refusal extends Error {}

/**
 * A YAML document from `parseYaml` as a TOML table, ready for `printToml`. The document must be a mapping.
 *
 * Aliases are expanded and merge keys applied, within the limits of `yamlToJs`. Keys keep their order and the last
 * value of a repeated key. Integers stay integers and keep every digit up to 64 bits; floats stay floats, written as
 * the shortest text that reads back as the same double (`1.50` becomes `1.5`, `1e3` becomes `1000.0`), and `.inf`,
 * `-.inf` and `.nan` become `inf`, `-inf` and `nan`. Timestamps become TOML dates and date-times: a date alone stays a
 * local date, and a time keeps its fraction and its offset as written. Lists become arrays, which may mix types as
 * TOML 1.0 allows. Other values are written as `YamlTomlNote` describes.
 */
export function yamlToToml(document: Document): FromYamlResult {
  const value = yamlToJs(document, { mapAsMap: true, bigInts: true });
  if (!value.ok) return value;
  const root = value.value;
  if (!(root instanceof Map)) {
    return {
      ok: false,
      message: `A TOML document is a table of keys and values, so the YAML must be a mapping (key: value) at the top, not ${describe(root)}.`,
    };
  }

  // The parsed timestamps are the same `Date` objects as in the document, which keeps the text they were written as.
  const dateSources = new Map<Date, string>();
  visit(document, {
    Scalar(_key, node) {
      if (node.value instanceof Date && typeof node.source === 'string') dateSources.set(node.value, node.source);
    },
  });

  const notes = new Set<YamlTomlNote>();

  function convert(item: unknown, path: string, depth: number): TomlNode {
    if (typeof item === 'string') {
      if (hasLoneSurrogate(item)) throw loneSurrogate(`The string at ${path}`);
      return { type: 'string', value: item };
    }
    if (typeof item === 'boolean') return { type: 'boolean', value: item };
    if (typeof item === 'bigint') {
      if (item >= MIN_INTEGER && item <= MAX_INTEGER) return { type: 'integer', text: item.toString() };
      notes.add('big-number');
      return { type: 'string', value: item.toString() };
    }
    if (typeof item === 'number') return { type: 'float', text: floatText(item) };
    if (item instanceof Date) return { type: 'datetime', text: dateText(item) };
    if (item instanceof Uint8Array) {
      notes.add('binary');
      return { type: 'string', value: bytesToBase64(item) };
    }
    if (depth >= MAX_DEPTH) {
      throw new Refusal(`The YAML is nested more than ${MAX_DEPTH} levels deep, which is too deep to write as TOML.`);
    }
    if (Array.isArray(item) || item instanceof Set) {
      if (item instanceof Set) notes.add('set');
      return {
        type: 'array',
        items: [...item].map((member: unknown, index) => {
          const itemPath = `${path}[${index}]`;
          if (member === null || member === undefined) {
            throw new Refusal(
              `${itemPath} is null. TOML has no null, and leaving it out would move the items after it. Remove it or use another value.`,
            );
          }
          return convert(member, itemPath, depth + 1);
        }),
      };
    }
    if (item instanceof Map) return table(item, path, depth);
    // Nothing else comes from `yamlToJs` with `mapAsMap`; `null` is handled by the callers.
    throw new Refusal(`The value at ${path} cannot be written as TOML.`);
  }

  function table(map: Map<unknown, unknown>, path: string, depth: number): TomlTableNode {
    const result: TomlTableNode = { type: 'table', keys: [], values: [] };
    const positions = new Map<string, number>();
    for (const [rawKey, item] of map) {
      const key = keyText(rawKey);
      const keyPath = path === '' ? formatKey(key) : `${path}.${formatKey(key)}`;
      if (hasLoneSurrogate(key)) throw loneSurrogate(`The key ${keyPath.replace(/[\uD800-\uDFFF]/g, escapeCodeUnit)}`);
      const position = positions.get(key);
      if (position !== undefined) notes.add('same-key');
      if (item === null || item === undefined) {
        notes.add('null');
        // The last value wins, so a later null removes an earlier value.
        if (position !== undefined) {
          result.keys.splice(position, 1);
          result.values.splice(position, 1);
          positions.delete(key);
          positions.forEach((at, name) => at > position && positions.set(name, at - 1));
        }
        continue;
      }
      const value = convert(item, keyPath, depth + 1);
      if (position === undefined) {
        positions.set(key, result.keys.length);
        result.keys.push(key);
        result.values.push(value);
      } else {
        result.values[position] = value;
      }
    }
    return result;
  }

  function keyText(key: unknown): string {
    if (typeof key === 'string') return key;
    notes.add('key');
    if (key === null || key === undefined) return 'null';
    if (typeof key === 'boolean' || typeof key === 'bigint') return String(key);
    if (typeof key === 'number') return floatText(key);
    if (key instanceof Date) return dateText(key);
    if (key instanceof Uint8Array) return bytesToBase64(key);
    // A list or mapping as a key: its JSON on one line, as the YAML to JSON tool writes it.
    return printJson(jsToJson(key).node, { indent: null, sortKeys: false }) ?? '';
  }

  /** The TOML text of a timestamp: as written when it is a valid TOML date or date-time, otherwise in UTC. */
  function dateText(date: Date): string {
    const written = fromSource(dateSources.get(date));
    if (written !== null) {
      if (written.utc) notes.add('utc');
      return written.text;
    }
    const iso = Number.isNaN(date.getTime()) ? '' : date.toISOString();
    if (!/^\d{4}-/.test(iso)) throw new Refusal(`The timestamp ${dateSources.get(date) ?? ''} is outside the years 0000 to 9999.`);
    notes.add('utc');
    return iso.replace('.000Z', 'Z');
  }

  try {
    return { ok: true, table: table(root, '', 0), notes: [...notes] };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { ok: false, message: error.message };
  }
}

/**
 * A finite float as TOML text: the shortest text that reads back as the same double, with `.0` added to whole numbers
 * (`1000.0`, `-0.0`), and `1e+21` as JavaScript writes it, which TOML also reads. Not-finite values are `inf`, `-inf`
 * and `nan`.
 */
export function floatText(value: number): string {
  if (Number.isNaN(value)) return 'nan';
  if (!Number.isFinite(value)) return value > 0 ? 'inf' : '-inf';
  if (Object.is(value, -0)) return '-0.0';
  const text = String(value);
  return /[.e]/.test(text) ? text : `${text}.0`;
}

/**
 * A YAML timestamp's text as a TOML date or date-time, or null when it is not one TOML can hold as written (a day or
 * hour that does not exist, a leap second). A date alone is a local date. A date and time keep the digits of the
 * fraction and the offset as written; with no time zone they are in UTC, as YAML reads them, and `utc` is set.
 */
export function fromSource(source: string | undefined): { text: string; utc: boolean } | null {
  const match = source === undefined ? null : TIMESTAMP.exec(source.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second, fraction, zone] = match;
  const [y, mo, d] = [Number(year), Number(month), Number(day)];
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  const date = `${year}-${pad(month)}-${pad(day)}`;
  if (hour === undefined) return { text: date, utc: false };
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;
  const time = `${pad(hour)}:${minute}:${second}${fraction ? `.${fraction}` : ''}`;
  if (zone === undefined) return { text: `${date}T${time}Z`, utc: true };
  if (zone === 'Z') return { text: `${date}T${time}Z`, utc: false };
  const offset = /^([-+])(\d{1,2}):?(\d{2})?$/.exec(zone);
  if (!offset || Number(offset[2]) > 23 || Number(offset[3] ?? 0) > 59) return null;
  return { text: `${date}T${time}${offset[1]}${pad(offset[2])}:${offset[3] ?? '00'}`, utc: false };
}

function pad(digits: string): string {
  return digits.padStart(2, '0');
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function describe(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'a list';
  if (value instanceof Set) return 'a set';
  if (value instanceof Date) return 'a timestamp';
  if (value instanceof Uint8Array) return 'binary data';
  if (typeof value === 'string') return 'a string';
  if (typeof value === 'boolean') return String(value);
  return 'a number';
}

function escapeCodeUnit(character: string): string {
  return `\\u${character.charCodeAt(0).toString(16).toUpperCase()}`;
}

function loneSurrogate(what: string): Refusal {
  return new Refusal(`${what} has half of a UTF-16 surrogate pair (a \\uD800 to \\uDFFF escape on its own), which TOML cannot hold.`);
}
