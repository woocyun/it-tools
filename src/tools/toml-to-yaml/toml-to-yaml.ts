import { readLayout } from '@/toml/layout';
import { parseToml } from '@/toml/parse';
import { tomlToYaml, type YamlNote } from '@/toml/to-yaml';
import { valueToYaml, type ValueToYamlOptions } from '@/yaml/stringify';

export type ConvertResult =
  /** Nothing but whitespace. */
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; yaml: string; notes: YamlNote[] };

/**
 * Reads a TOML document and writes it as one YAML 1.2 document. Keys keep the order of the text, integers keep every
 * digit, floats stay floats (`1.0`), and dates are written as timestamps where YAML reads them the same way.
 */
export function convertTomlToYaml(text: string, options: ValueToYamlOptions): ConvertResult {
  if (text.trim() === '') return { kind: 'empty' };
  const parsed = parseToml(text);
  if (!parsed.ok) {
    const { line, column, message } = parsed.error;
    return { kind: 'error', message: `Line ${line}, column ${column}: ${message}` };
  }
  const result = tomlToYaml(parsed.table, readLayout(text, parsed.table));
  if (!result.ok) return { kind: 'error', message: result.message };
  return { kind: 'ok', yaml: valueToYaml(result.value, options), notes: result.notes };
}

const NOTES: Readonly<Record<YamlNote, string>> = {
  'local-time':
    'YAML reads a timestamp with no offset as UTC and has no times without a date, so local date-times and local times were written as strings, as they appear in the TOML.',
};

export function describeNote(note: YamlNote): string {
  return NOTES[note];
}
