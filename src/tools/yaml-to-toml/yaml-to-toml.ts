import { isScalar } from 'yaml';

import { yamlToToml, type YamlTomlNote } from '@/toml/from-yaml';
import { printToml, type TomlPrintOptions } from '@/toml/stringify';
import { lineAndColumn, parseYaml, type YamlIssue, type YamlVersion } from '@/yaml/parse';

export type ConvertOptions = TomlPrintOptions & { version: YamlVersion };

export type ConvertResult =
  /** Nothing but whitespace or comments, or a document with nothing in it. */
  | { kind: 'empty'; warnings: YamlIssue[] }
  | { kind: 'error'; message: string; warnings: YamlIssue[] }
  | { kind: 'ok'; toml: string; notes: YamlTomlNote[]; warnings: YamlIssue[] };

/**
 * Reads YAML and writes it as a TOML 1.0 document, keeping the order of keys, integers apart from floats and dates as
 * dates. The YAML must be one document whose top is a mapping; a TOML file holds one table, so several documents
 * (separated by `---`) are refused.
 */
export function convertYamlToToml(text: string, { version, ...options }: ConvertOptions): ConvertResult {
  const parsed = parseYaml(text, { version });
  const { warnings } = parsed;
  if (!parsed.ok) return { kind: 'error', message: formatIssue(parsed.error), warnings };
  const { documents } = parsed;
  if (documents.length === 0) return { kind: 'empty', warnings };
  if (documents.length > 1) {
    const second = lineAndColumn(text, documents[1].range[0]);
    const message = `The text has ${documents.length.toLocaleString('en-US')} YAML documents, but a TOML file holds one. Convert them one at a time.`;
    return { kind: 'error', message: formatIssue({ message, ...second }), warnings };
  }
  const { contents } = documents[0];
  // A document with nothing after `---` reads as an empty null scalar.
  if (contents === null || (isScalar(contents) && contents.value === null && contents.source === '')) {
    return { kind: 'empty', warnings };
  }

  const result = yamlToToml(documents[0]);
  if (!result.ok) return { kind: 'error', message: result.message, warnings };
  return { kind: 'ok', toml: printToml(result.table, options), notes: result.notes, warnings };
}

export function formatIssue({ line, column, message }: YamlIssue): string {
  return `Line ${line}, column ${column}: ${message}`;
}

const NOTES: Readonly<Record<YamlTomlNote, string>> = {
  null: 'TOML has no null, so keys whose value is null were left out.',
  'big-number': 'Integers beyond 64 bits were written as strings with the same digits, as TOML cannot hold them as numbers.',
  utc: 'Timestamps with no time zone are in UTC in YAML, so they were written ending in Z. So were dates that do not exist, such as February 30, as the day YAML reads them as.',
  key: 'Keys that are not text, such as numbers, true, null or lists, were written as strings.',
  'same-key': 'Two keys became the same string, such as 1 and "1". The last value is kept.',
  binary: 'Binary values were written as Base64 strings.',
  set: 'Sets were written as arrays of their members.',
};

export function describeNote(note: YamlTomlNote): string {
  return NOTES[note];
}
