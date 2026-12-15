import type { JsonNode } from '@/json/parse';

export type CsvToJsonOptions = {
  /**
   * Write cells that are a JSON number, `true`, `false` or `null` as those
   * values, and empty cells as `null`. Otherwise every cell is a string.
   * Numbers keep the digits they were written with.
   */
  detectTypes: boolean;
};

export type CsvToJson = {
  /** An array with an object per record after the first. */
  node: JsonNode;
  rows: number;
  columns: number;
  /** Column names that appear more than once. Each copy becomes its own key. */
  repeatedNames: string[];
  /** Records with a different number of fields than the first one. */
  unevenRows: number;
};

/** The same numbers that JSON accepts, so that `007` or `1,5` stay text. */
const NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

/**
 * Turns CSV records into a JSON array of objects, taking the keys from the
 * first record. A record with fewer fields than the first one is filled out
 * with empty cells; fields past the last name are left out.
 */
export function rowsToJson(records: readonly (readonly string[])[], { detectTypes }: CsvToJsonOptions): CsvToJson {
  const [names = [], ...rows] = records;
  const keys = names.map((name) => JSON.stringify(name));
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) repeated.add(name);
    seen.add(name);
  }

  function value(text: string): JsonNode {
    if (!detectTypes) return JSON.stringify(text);
    if (text === '') return 'null';
    if (text === 'true' || text === 'false' || text === 'null' || NUMBER.test(text)) return text;
    return JSON.stringify(text);
  }

  let unevenRows = 0;
  const objects: JsonNode[] = rows.map((row) => {
    if (row.length !== names.length) unevenRows += 1;
    return { type: 'object', keys, values: keys.map((_, column) => value(row[column] ?? '')) };
  });
  return {
    node: { type: 'array', values: objects },
    rows: rows.length,
    columns: names.length,
    repeatedNames: [...repeated],
    unevenRows,
  };
}
