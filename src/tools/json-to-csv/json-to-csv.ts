import { escapeFormula, looksLikeFormula, writeCsv, type WriteOptions } from '@/csv/write';
import type { JsonNode, JsonObject } from '@/json/parse';
import { printJson } from '@/json/print';

export type TableOptions = {
  /** Flatten nested objects into dotted column names, or write them as JSON text. */
  nested: 'flatten' | 'json';
  /** Write `null` as an empty cell, or as the word null. */
  nullAsEmpty: boolean;
  /** Put a single quote in front of text that a spreadsheet would read as a formula. */
  escapeFormulas: boolean;
};

export type Table = {
  /** Column names, or null when the rows were arrays and have none. */
  header: string[] | null;
  rows: string[][];
  /** Text cells, column names included, that a spreadsheet would read as a formula. */
  formulaCells: number;
  /** Rows in which two values went to the same column. The last one is kept. */
  rowsWithClashes: number;
};

export type TableResult = { ok: true; table: Table } | { ok: false; message: string };

const SHAPE_MESSAGE = 'Expected an array of objects, a single object, or an array of arrays.';

/**
 * Lays out JSON as a table.
 *
 * - An array of objects gives a row per object. The columns are every key
 *   found, in the order they first appear; a row without a key has an empty
 *   cell there.
 * - A single object gives one row.
 * - An array of arrays gives the rows as they are, with no column names.
 *   Shorter rows are filled out with empty cells.
 *
 * Strings are written without their quotes and escapes. Numbers keep the
 * digits they were written with. Arrays inside a row become JSON text.
 */
export function jsonToTable(root: JsonNode, options: TableOptions): TableResult {
  let items: JsonNode[];
  if (typeof root === 'string') return { ok: false, message: `${SHAPE_MESSAGE} This is a single value.` };
  if (root.type === 'object') items = [root];
  else items = root.values;

  if (items.length === 0) {
    return { ok: true, table: { header: [], rows: [], formulaCells: 0, rowsWithClashes: 0 } };
  }
  const kind = typeof items[0] === 'string' ? 'value' : items[0].type;
  const position = items.findIndex((item) => typeof item === 'string' || item.type !== kind);
  if (kind === 'value' || position !== -1) {
    const at = kind === 'value' ? 0 : position;
    return {
      ok: false,
      message: `${SHAPE_MESSAGE} Item ${at + 1} of the array is ${describe(items[at])}.`,
    };
  }

  let formulaCells = 0;
  function textCell(text: string): string {
    if (!looksLikeFormula(text)) return text;
    formulaCells += 1;
    return options.escapeFormulas ? escapeFormula(text) : text;
  }

  function cell(node: JsonNode): string {
    if (typeof node !== 'string') return printJson(node, { indent: null, sortKeys: false }) ?? '';
    if (node.startsWith('"')) return textCell(stringValue(node));
    if (node === 'null') return options.nullAsEmpty ? '' : 'null';
    return node;
  }

  if (kind === 'array') {
    const rows = items.map((item) => (item as { values: JsonNode[] }).values.map(cell));
    const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
    for (const row of rows) while (row.length < width) row.push('');
    return { ok: true, table: { header: null, rows, formulaCells, rowsWithClashes: 0 } };
  }

  const columns = new Map<string, number>();
  let rowsWithClashes = 0;
  const sparseRows = (items as JsonObject[]).map((object) => {
    const row: string[] = [];
    let clash = false;
    function put(name: string, value: string) {
      let column = columns.get(name);
      if (column === undefined) {
        column = columns.size;
        columns.set(name, column);
      }
      if (row[column] !== undefined) clash = true;
      row[column] = value;
    }
    // Nested objects are walked with a list instead of the call stack, so they can be nested to any depth.
    const open = [{ node: object, prefix: '', next: 0 }];
    while (open.length > 0) {
      const frame = open[open.length - 1];
      if (frame.next === frame.node.keys.length) {
        open.pop();
        continue;
      }
      const name = frame.prefix + stringValue(frame.node.keys[frame.next]);
      const value = frame.node.values[frame.next];
      frame.next += 1;
      if (options.nested === 'flatten' && typeof value !== 'string' && value.type === 'object' && value.values.length > 0) {
        open.push({ node: value, prefix: `${name}.`, next: 0 });
      } else {
        put(name, cell(value));
      }
    }
    if (clash) rowsWithClashes += 1;
    return row;
  });

  const header = [...columns.keys()].map(textCell);
  const rows = sparseRows.map((row) => Array.from({ length: header.length }, (_, column) => row[column] ?? ''));
  return { ok: true, table: { header, rows, formulaCells, rowsWithClashes } };
}

/** The table as CSV, with the column names first when there are some and `withHeader` is set. */
export function tableToCsv(table: Table, withHeader: boolean, options: WriteOptions): string {
  const rows = withHeader && table.header ? [table.header, ...table.rows] : table.rows;
  return writeCsv(rows, options);
}

/** The text a JSON string's source stands for. */
function stringValue(source: string): string {
  return source.includes('\\') ? (JSON.parse(source) as string) : source.slice(1, -1);
}

function describe(node: JsonNode): string {
  if (typeof node !== 'string') return node.type === 'array' ? 'an array' : 'an object';
  if (node.startsWith('"')) return 'a string';
  if (node === 'null') return 'null';
  if (node === 'true' || node === 'false') return node;
  return 'a number';
}
