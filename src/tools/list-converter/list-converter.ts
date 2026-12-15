import { writeCsv } from '@/csv/write';
import { printJson } from '@/json/print';

export type Split = 'line' | 'comma' | 'semicolon' | 'tab' | 'whitespace' | 'custom';

export type Sort = 'none' | 'az' | 'za' | 'natural' | 'length';

export type LetterCase = 'keep' | 'lower' | 'upper';

export type InputOptions = {
  split: Split;
  /** The separator for `split: 'custom'`, as typed: `\n`, `\t` and `\\` stand for a line break, a tab and a backslash. */
  customSplit: string;
  trim: boolean;
  removeEmpty: boolean;
  removeDuplicates: boolean;
  sort: Sort;
  reverse: boolean;
  letterCase: LetterCase;
};

export type Format = 'custom' | 'json' | 'sql' | 'markdown' | 'csv';

export type OutputOptions = {
  format: Format;
  /** Between items, for the custom format, as typed: `\n`, `\t` and `\\` are read as in `customSplit`. */
  separator: string;
  /** Before and after each item, for the custom format. */
  prefix: string;
  suffix: string;
  /** Before and after the whole list, for the custom format. */
  open: string;
  close: string;
};

export type Converted = {
  /** Items the input was split into, before any were removed. */
  before: number;
  items: string[];
  output: string;
};

/** Line breaks as Windows, old Macs and everything else write them. */
const LINE_BREAK = /\r\n|\r|\n/;

const SEPARATORS: Readonly<Record<Exclude<Split, 'line' | 'whitespace' | 'custom'>, string>> = {
  comma: ',',
  semicolon: ';',
  tab: '\t',
};

/**
 * Reads `\n`, `\t` and `\\` in a separator typed on a phone, which has no tab
 * key and cannot type a line break into a one-line field. Any other backslash
 * is kept as it is.
 */
export function unescapeSeparator(text: string): string {
  return text.replace(/\\([nt\\])/g, (_, letter: string) => (letter === 'n' ? '\n' : letter === 't' ? '\t' : '\\'));
}

/** Splits the input into items. Empty input has no items. */
export function splitItems(text: string, split: Split, customSplit: string): string[] {
  if (text === '') return [];
  switch (split) {
    case 'line': {
      const lines = text.split(LINE_BREAK);
      // A line break at the very end closes the last line rather than starting another.
      if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
      return lines;
    }
    case 'whitespace': {
      const trimmed = text.trim();
      return trimmed === '' ? [] : trimmed.split(/\s+/);
    }
    case 'custom': {
      const separator = unescapeSeparator(customSplit);
      return separator === '' ? [text] : text.split(separator);
    }
    default:
      return text.split(SEPARATORS[split]);
  }
}

/** The number of characters as a reader counts them: an emoji is one, not two. */
function length(text: string): number {
  return Array.from(text).length;
}

/** Sorts a copy of the items. Items that compare the same keep their order. */
export function sortItems(items: readonly string[], sort: Sort): string[] {
  const sorted = [...items];
  if (sort === 'none') return sorted;
  if (sort === 'length') return sorted.sort((a, b) => length(a) - length(b));
  const collator = new Intl.Collator('en', { numeric: sort === 'natural' });
  return sorted.sort(sort === 'za' ? (a, b) => collator.compare(b, a) : collator.compare);
}

/** Splits and cleans up the input, in the order the options are listed. */
export function readItems(text: string, options: InputOptions): { before: number; items: string[] } {
  const split = splitItems(text, options.split, options.customSplit);
  let items = split;
  if (options.trim) items = items.map((item) => item.trim());
  if (options.letterCase === 'lower') items = items.map((item) => item.toLowerCase());
  if (options.letterCase === 'upper') items = items.map((item) => item.toUpperCase());
  if (options.removeEmpty) items = items.filter((item) => item !== '');
  if (options.removeDuplicates) items = [...new Set(items)];
  items = sortItems(items, options.sort);
  if (options.reverse) items.reverse();
  return { before: split.length, items };
}

/** A JSON array of strings on one line, with every string escaped. */
export function toJsonArray(items: readonly string[]): string {
  // Without an indent the printer never gives up on a long text.
  return printJson({ type: 'array', values: items.map((item) => JSON.stringify(item)) }, { indent: null, sortKeys: false })!;
}

/** A list for SQL's `IN`, each item a string literal with its single quotes doubled. */
export function toSqlList(items: readonly string[]): string {
  return `(${items.map((item) => `'${item.replaceAll("'", "''")}'`).join(', ')})`;
}

/** A Markdown bullet list. A line break inside an item would end the bullet, so it becomes a space. */
export function toMarkdownList(items: readonly string[]): string {
  return items.map((item) => `- ${item.replace(/\r\n|\r|\n/g, ' ')}`).join('\n');
}

/** One CSV record, quoted as RFC 4180 does. */
export function toCsvRow(items: readonly string[]): string {
  return items.length === 0 ? '' : writeCsv([items], { delimiter: ',', lineEnding: '\r\n' });
}

export function writeItems(items: readonly string[], options: OutputOptions): string {
  switch (options.format) {
    case 'json':
      return toJsonArray(items);
    case 'sql':
      return toSqlList(items);
    case 'markdown':
      return toMarkdownList(items);
    case 'csv':
      return toCsvRow(items);
    case 'custom': {
      const { prefix, suffix } = options;
      const body = items.map((item) => prefix + item + suffix).join(unescapeSeparator(options.separator));
      return options.open + body + options.close;
    }
  }
}

export function convertList(text: string, input: InputOptions, output: OutputOptions): Converted {
  const { before, items } = readItems(text, input);
  return { before, items, output: writeItems(items, output) };
}
