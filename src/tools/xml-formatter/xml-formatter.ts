import { parseXml } from '@/xml/parse';
import { countKeptAsWritten, printXml, type Indent } from '@/xml/print';
import type { XmlElement, XmlProblem } from '@/xml/types';

export type FormatOptions = {
  /** Null minifies. */
  indent: Indent | null;
  collapseEmpty: boolean;
};

export type FormatResult =
  | { kind: 'empty' }
  | { kind: 'error'; error: XmlProblem; warnings: XmlProblem[] }
  | {
      kind: 'ok';
      output: string;
      root: string;
      elements: number;
      /** Elements whose content was left as written, because it mixes text with markup or preserves space. */
      keptAsWritten: number;
      warnings: XmlProblem[];
    };

/** Checks XML for well-formedness and prints it indented or minified. */
export function formatXml(input: string, options: FormatOptions): FormatResult {
  const parsed = parseXml(input);
  if (!parsed.ok) return { kind: 'error', error: parsed.error, warnings: parsed.warnings };
  const { document } = parsed;
  if (!document) return { kind: 'empty' };
  return {
    kind: 'ok',
    output: printXml(document, options),
    root: document.root.name,
    elements: countElements(document.root),
    keptAsWritten: countKeptAsWritten(document),
    warnings: parsed.warnings,
  };
}

export function countElements(root: XmlElement): number {
  let count = 0;
  const pending = [root];
  for (let element = pending.pop(); element; element = pending.pop()) {
    count++;
    for (const child of element.children) if (child.type === 'element') pending.push(child);
  }
  return count;
}

/** A line or two about the content left as written, or null if there is none. */
export function keptNote(keptAsWritten: number): string | null {
  if (keptAsWritten === 0) return null;
  const one = keptAsWritten === 1;
  const elements = one ? '1 element mixes' : `${keptAsWritten.toLocaleString('en-US')} elements mix`;
  return (
    `Text is never changed: ${elements} text with other content or ${one ? 'uses' : 'use'} xml:space="preserve", ` +
    `so ${one ? 'its' : 'their'} content is kept as written.`
  );
}

export function problemText(problem: XmlProblem): string {
  return `Line ${problem.line}, column ${problem.column}: ${problem.message}`;
}
