import { printJson, type Indent } from '@/json/print';
import { readLayout } from '@/toml/layout';
import { parseToml } from '@/toml/parse';
import { tomlToJson, type JsonNote } from '@/toml/to-json';

export type ConvertOptions = {
  /** What to indent with, or null for minified JSON on one line. */
  indent: Indent | null;
};

export type ConvertResult =
  /** Nothing but whitespace. */
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; json: string; notes: JsonNote[] };

/**
 * Reads a TOML document and writes it as a JSON object. Keys keep the order of the text, integers keep every digit,
 * floats stay floats (`1.0`), and dates and times are written as strings as they appear in the text.
 */
export function convertTomlToJson(text: string, { indent }: ConvertOptions): ConvertResult {
  if (text.trim() === '') return { kind: 'empty' };
  const parsed = parseToml(text);
  if (!parsed.ok) {
    const { line, column, message } = parsed.error;
    return { kind: 'error', message: `Line ${line}, column ${column}: ${message}` };
  }
  const { node, notes } = tomlToJson(parsed.table, readLayout(text, parsed.table));
  const json = printJson(node, { indent, sortKeys: false });
  if (json === null) return { kind: 'error', message: 'The JSON would be too long to indent. It can still be minified.' };
  return { kind: 'ok', json, notes };
}

const NOTES: Readonly<Record<JsonNote, string>> = {
  date: 'JSON has no dates, so dates and times are written as strings, as they appear in the TOML.',
  'not-finite': 'JSON has no infinity or NaN, so inf, -inf and nan are written as the strings "inf", "-inf" and "nan".',
};

export function describeNote(note: JsonNote): string {
  return NOTES[note];
}
