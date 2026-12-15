import { parseJson } from '@/json/parse';
import { jsonToToml, type TomlNote } from '@/toml/from-json';
import { printToml, type TomlPrintOptions } from '@/toml/stringify';

export type ConvertResult =
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; toml: string; notes: TomlNote[] };

/** Reads JSON and writes it as a TOML 1.0 document, keeping the order of keys and every digit of 64-bit integers. */
export function convertJsonToToml(input: string, options: TomlPrintOptions): ConvertResult {
  const parsed = parseJson(input);
  if (!parsed.ok) {
    const { line, column, message } = parsed.error;
    return { kind: 'error', message: `Line ${line}, column ${column}: ${message}` };
  }
  if (parsed.node === null) return { kind: 'empty' };
  const result = jsonToToml(parsed.node);
  if (!result.ok) return { kind: 'error', message: result.message };
  return { kind: 'ok', toml: printToml(result.table, options), notes: result.notes };
}

const NOTES: Record<TomlNote, string> = {
  null: 'TOML has no null, so keys whose value is null were left out.',
  'big-number':
    'Integers beyond 64 bits and numbers too large for a float were written as strings with the same digits, as TOML cannot hold them as numbers.',
};

export function describeNote(note: TomlNote): string {
  return NOTES[note];
}
