import type { JsonNode } from '@/json/parse';
import { printJson, type Indent } from '@/json/print';
import { parseYaml, type YamlIssue, type YamlVersion } from '@/yaml/parse';
import { yamlToJs } from '@/yaml/to-js';
import { jsToJson, type JsonNote } from '@/yaml/to-json';

export type ConvertOptions = {
  version: YamlVersion;
  /** What to indent with, or null for minified JSON on one line. */
  indent: Indent | null;
};

export type ConvertResult =
  /** Nothing but whitespace or comments. */
  | { kind: 'empty'; warnings: YamlIssue[] }
  | { kind: 'error'; message: string; warnings: YamlIssue[] }
  | { kind: 'ok'; json: string; documents: number; notes: JsonNote[]; warnings: YamlIssue[] };

/**
 * Reads YAML and writes it as JSON. One document gives its value; several (separated by `---`) give an array with
 * one item per document. Aliases are expanded and merge keys applied. Values JSON cannot hold are written as
 * `jsToJson` describes, and each kind is reported once in `notes`.
 */
export function convertYamlToJson(text: string, { version, indent }: ConvertOptions): ConvertResult {
  const parsed = parseYaml(text, { version });
  const { warnings } = parsed;
  if (!parsed.ok) return { kind: 'error', message: formatIssue(parsed.error), warnings };
  if (parsed.documents.length === 0) return { kind: 'empty', warnings };

  const nodes: JsonNode[] = [];
  const notes = new Set<JsonNote>();
  for (const [index, document] of parsed.documents.entries()) {
    const value = yamlToJs(document, { mapAsMap: true });
    if (!value.ok) {
      const where = parsed.documents.length > 1 ? `Document ${index + 1}: ` : '';
      return { kind: 'error', message: `${where}${value.message}`, warnings };
    }
    const mapped = jsToJson(value.value);
    nodes.push(mapped.node);
    for (const note of mapped.notes) notes.add(note);
  }

  const root: JsonNode = nodes.length === 1 ? nodes[0] : { type: 'array', values: nodes };
  const json = printJson(root, { indent, sortKeys: false });
  if (json === null) {
    return { kind: 'error', message: 'The JSON would be too long to indent. It can still be minified.', warnings };
  }
  return { kind: 'ok', json, documents: nodes.length, notes: [...notes], warnings };
}

export function formatIssue({ line, column, message }: YamlIssue): string {
  return `Line ${line}, column ${column}: ${message}`;
}

const NOTE_TEXT: Readonly<Record<JsonNote, string>> = {
  key: 'Keys that are not text, such as numbers, true, null or lists, are written as strings.',
  'same-key': 'Two keys became the same string, such as 1 and "1". The last value is kept.',
  timestamp: 'Timestamps are written as ISO 8601 strings in UTC.',
  binary: 'Binary values are written as Base64 strings.',
  'not-finite': '.inf, -.inf and .nan are written as the strings ".inf", "-.inf" and ".nan".',
  set: 'Sets are written as arrays of their members.',
};

/** Lines explaining how the result differs from the YAML, for the footer under it. */
export function describeNotes(documents: number, notes: readonly JsonNote[]): string[] {
  const lines = documents > 1 ? [`The text has ${documents.toLocaleString('en-US')} documents, so the JSON is an array with one item for each.`] : [];
  return [...lines, ...notes.map((note) => NOTE_TEXT[note])];
}
