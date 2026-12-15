import type { JsonNode } from '@/json/parse';

import { plainLayout, type TomlLayout } from './layout';

/**
 * Something about a TOML value that JSON has no way to say, so it was written another way.
 *
 * - `date`: a date-time, date or time became a string: as written in the text when a layout from `readLayout` is
 *   given, such as `"1979-05-27 07:32:00Z"` or `"07:32:00"`, otherwise in TOML's form with milliseconds on times, such
 *   as `"1979-05-27T07:32:00.000Z"`, `"1979-05-27"` or `"07:32:00.000"`.
 * - `not-finite`: `inf`, `-inf` and `nan` became the strings `"inf"`, `"-inf"` and `"nan"`.
 */
export type JsonNote = 'date' | 'not-finite';

export type JsonMapping = {
  node: JsonNode;
  /** Each kind once, in the order first met. */
  notes: JsonNote[];
};

/**
 * A value from `parseToml` as a JSON node, ready for `printJson`.
 *
 * Integers (`bigint`) keep every digit. Floats are written as the shortest text that reads back as the same double, with
 * `.0` on whole numbers so they still read as floats (`1.0`, `-0.0`, `1e+21`). Tables keep the order of `layout`, which
 * by default is the order `parseToml` gives their keys: pass `readLayout(text, table)` for the order of the text.
 */
export function tomlToJson(value: unknown, layout: TomlLayout = plainLayout): JsonMapping {
  const notes = new Set<JsonNote>();

  function convert(item: unknown): JsonNode {
    if (typeof item === 'bigint') return item.toString();
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) {
        notes.add('not-finite');
        return JSON.stringify(Number.isNaN(item) ? 'nan' : item > 0 ? 'inf' : '-inf');
      }
      return floatText(item);
    }
    if (typeof item === 'boolean') return item ? 'true' : 'false';
    if (typeof item === 'string') return JSON.stringify(item);
    if (item instanceof Date) {
      notes.add('date');
      return JSON.stringify(layout.dateText(item) ?? item.toISOString());
    }
    if (Array.isArray(item)) return { type: 'array', values: item.map(convert) };
    if (typeof item === 'object' && item !== null) {
      const keys = layout.keys(item);
      return {
        type: 'object',
        keys: keys.map((key) => JSON.stringify(key)),
        values: keys.map((key) => convert((item as Record<string, unknown>)[key])),
      };
    }
    throw new TypeError(`Not a TOML value: ${String(item)}`);
  }

  const node = convert(value);
  return { node, notes: [...notes] };
}

/** A finite double as JSON text that still reads as a float. */
function floatText(value: number): string {
  if (Object.is(value, -0)) return '-0.0';
  const text = String(value);
  return /[.e]/.test(text) ? text : `${text}.0`;
}
