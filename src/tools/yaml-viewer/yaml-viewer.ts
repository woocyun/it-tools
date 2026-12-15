import type { Document } from 'yaml';

import { parseYaml, type YamlIssue, type YamlVersion } from '@/yaml/parse';
import { stringifyYaml, type YamlIndent } from '@/yaml/stringify';

export type ViewOptions = {
  version: YamlVersion;
  indent: YamlIndent;
  expandFlow: boolean;
};

export type View =
  /** Nothing but whitespace or comments. */
  | { state: 'empty'; warnings: YamlIssue[] }
  | { state: 'error'; error: YamlIssue; warnings: YamlIssue[] }
  | { state: 'ok'; documents: Document.Parsed[]; output: string; warnings: YamlIssue[] };

/** Checks YAML and prints it again with the chosen indent. */
export function viewYaml(text: string, { version, indent, expandFlow }: ViewOptions): View {
  const parsed = parseYaml(text, { version });
  if (!parsed.ok) return { state: 'error', error: parsed.error, warnings: parsed.warnings };
  if (parsed.documents.length === 0) return { state: 'empty', warnings: parsed.warnings };
  const output = stringifyYaml(parsed.documents, { indent, expandFlow });
  return { state: 'ok', documents: parsed.documents, output, warnings: parsed.warnings };
}

export function formatIssue({ line, column, message }: YamlIssue): string {
  return `Line ${line}, column ${column}: ${message}`;
}
