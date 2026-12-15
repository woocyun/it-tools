import { printJson, type Indent } from '@/json/print';
import { xmlToJson, type XmlToJsonOptions } from '@/xml/json-mapping';
import { parseXml } from '@/xml/parse';
import type { XmlProblem } from '@/xml/types';

export type ConvertOptions = XmlToJsonOptions & {
  /** Null minifies. */
  indent: Indent | null;
};

export type ConvertResult =
  | { kind: 'empty' }
  | { kind: 'error'; message: string; warnings: XmlProblem[] }
  | {
      kind: 'ok';
      json: string;
      root: string;
      /** Comments left out. */
      comments: number;
      /** Processing instructions left out. */
      processingInstructions: number;
      warnings: XmlProblem[];
    };

/** Reads XML and writes it as JSON with the mapping in `src/xml/json-mapping.ts`. */
export function convertXmlToJson(input: string, { types, alwaysArrays, indent }: ConvertOptions): ConvertResult {
  const parsed = parseXml(input);
  if (!parsed.ok) return { kind: 'error', message: problemText(parsed.error), warnings: parsed.warnings };
  const { document, warnings } = parsed;
  if (!document) return { kind: 'empty' };
  const { node, comments, processingInstructions } = xmlToJson(document, { types, alwaysArrays });
  const json = printJson(node, { indent, sortKeys: false });
  if (json === null) {
    return {
      kind: 'error',
      message: 'The indented JSON would be too long to show. Choose Minified to convert it.',
      warnings,
    };
  }
  return { kind: 'ok', json, root: document.root.name, comments, processingInstructions, warnings };
}

export function problemText(problem: XmlProblem): string {
  return `Line ${problem.line}, column ${problem.column}: ${problem.message}`;
}

/** A line about the comments and processing instructions left out, or null if there were none. */
export function leftOutNote(comments: number, processingInstructions: number): string | null {
  const parts: string[] = [];
  if (comments > 0) parts.push(count(comments, 'comment', 'comments'));
  if (processingInstructions > 0) {
    parts.push(count(processingInstructions, 'processing instruction', 'processing instructions'));
  }
  if (parts.length === 0) return null;
  const one = comments + processingInstructions === 1;
  return `${parts.join(' and ')} ${one ? 'was' : 'were'} left out: JSON has no place for ${one ? 'it' : 'them'}.`;
}

function count(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}
