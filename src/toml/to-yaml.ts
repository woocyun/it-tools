import { Scalar } from 'yaml';

import { MAX_DEPTH } from '@/yaml/from-json';

import { fromSource } from './from-yaml';
import { plainLayout, type TomlLayout } from './layout';

/**
 * Something about a TOML value that YAML has no way to say as it is, so it was written another way.
 *
 * - `local-time`: a local date-time (a date and time with no offset) or a local time became a string, as written in
 *   the text. YAML reads a timestamp with no time zone as UTC, and has no time without a date.
 */
export type YamlNote = 'local-time';

export type ToYamlResult = { ok: true; value: unknown; notes: YamlNote[] } | { ok: false; message: string };

const TIMESTAMP_TAG = 'tag:yaml.org,2002:timestamp';

/**
 * A table from `parseToml` as a value for `valueToYaml`, which prints it as one YAML 1.2 document.
 *
 * Tables become `Map`s in the order of `layout` (pass `readLayout(text, table)` for the order of the text), and arrays
 * of tables lists of mappings. Integers keep every digit. Floats stay floats: they are written as the shortest text
 * that reads back as the same double, with `.0` on whole numbers (`1.0`, `-0.0`, `1.0e+21`), and `inf`, `-inf` and
 * `nan` become `.inf`, `-.inf` and `.nan`.
 *
 * A date or time becomes a `!!timestamp` when YAML reads its text as the same moment or day: offset date-times
 * (`1979-05-27T07:32:00-08:00`, the fraction and offset as written) and local dates (`1979-05-27`). The explicit tag
 * makes YAML 1.2 readers, which have no timestamps of their own, read it as one too. Local date-times and local times
 * become strings, as `YamlNote` describes. This is the reverse of `yamlToToml`, so a document goes there and back.
 */
export function tomlToYaml(root: object, layout: TomlLayout = plainLayout): ToYamlResult {
  const notes = new Set<YamlNote>();
  let tooDeep = false;

  function convert(item: unknown, depth: number): unknown {
    if (typeof item === 'string' || typeof item === 'boolean' || typeof item === 'bigint') return item;
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) return item;
      const node = new Scalar(item);
      node.source = floatText(item);
      return node;
    }
    if (item instanceof Date) return dateValue(item);
    if (depth >= MAX_DEPTH) {
      tooDeep = true;
      return null;
    }
    if (Array.isArray(item)) {
      const items: unknown[] = [];
      for (const member of item) {
        items.push(convert(member, depth + 1));
        if (tooDeep) return null;
      }
      return items;
    }
    if (typeof item === 'object' && item !== null) {
      const map = new Map<string, unknown>();
      for (const key of layout.keys(item)) {
        map.set(key, convert((item as Record<string, unknown>)[key], depth + 1));
        if (tooDeep) return null;
      }
      return map;
    }
    throw new TypeError(`Not a TOML value: ${String(item)}`);
  }

  function dateValue(date: Date): unknown {
    // `T`, `Z` and the separating space may be lower case in TOML, but not in a YAML timestamp.
    const text = (layout.dateText(date) ?? date.toISOString()).toUpperCase();
    const read = fromSource(text);
    if (read === null || read.utc) {
      notes.add('local-time');
      return text;
    }
    const node = new Scalar(text);
    node.tag = TIMESTAMP_TAG;
    return node;
  }

  const value = convert(root, 0);
  if (tooDeep) {
    return { ok: false, message: `The TOML is nested more than ${MAX_DEPTH} levels deep, which is too deep to write as YAML.` };
  }
  return { ok: true, value, notes: [...notes] };
}

/**
 * A finite double as YAML text that reads back as the same float in YAML 1.2 and 1.1: the shortest text for it, with
 * `.0` on whole numbers and before an exponent with no point (`1000.0`, `-0.0`, `1.0e+21`), as YAML 1.1 floats need a
 * point.
 */
export function floatText(value: number): string {
  if (Object.is(value, -0)) return '-0.0';
  const text = String(value);
  const [mantissa, exponent] = text.split('e');
  const withPoint = mantissa.includes('.') ? mantissa : `${mantissa}.0`;
  return exponent === undefined ? withPoint : `${withPoint}e${exponent}`;
}
