import { Document, isCollection, isPair, isScalar, visit, type Scalar, type ToStringOptions, type YAMLMap, type YAMLSeq } from 'yaml';

import { keepNumbersAsWritten } from './parse';

export type YamlIndent = 2 | 4;

export type StringifyOptions = {
  indent?: YamlIndent;
  /** Writes `{ a: 1 }` and `[1, 2]` as block mappings and lists, one entry per line. Empty ones stay as `{}` and `[]`. */
  expandFlow?: boolean;
};

function toStringOptions(indent: YamlIndent): ToStringOptions {
  // A line width of 0 never folds long strings onto several lines.
  return { indent, lineWidth: 0, minContentWidth: 0 };
}

/**
 * Prints documents from `parseYaml` again, keeping their comments, anchors, aliases, tags, the style of each
 * string and the text of each number. Documents after the first start with `---`.
 *
 * The documents are not changed.
 */
export function stringifyYaml(documents: readonly Document[], { indent = 2, expandFlow = false }: StringifyOptions = {}): string {
  return documents
    .map((document, index) => {
      let printed = document;
      if (expandFlow) {
        printed = document.clone();
        visit(printed, (_key, node) => {
          if (isCollection(node) && node.items.length > 0) node.flow = false;
        });
      }
      const text = printed.toString(toStringOptions(indent));
      return index > 0 && !text.startsWith('---') ? `---\n${text}` : text;
    })
    .join('');
}

export type ValueToYamlOptions = {
  indent?: YamlIndent;
  /**
   * Writes a short list or mapping of plain values on one line, as `[1, 2]` or `{ x: 1, y: 2 }`. Nested ones, empty
   * ones, ones holding a multi-line string and ones longer than `SHORT_FLOW_WIDTH` stay in block style.
   */
  shortFlow?: boolean;
  /**
   * Also quotes strings that YAML 1.1 would read as another type, such as `yes`, `no`, `on`, `off`, `y`, `012`,
   * `1:30` and `2001-12-14`. Strings that YAML 1.2 would misread, such as `12`, `true` and `null`, are always quoted.
   */
  quoteYaml11?: boolean;
};

/** The most characters a list or mapping written on one line by `shortFlow` may take, without its indent. */
export const SHORT_FLOW_WIDTH = 60;

/**
 * Prints a JavaScript value as one YAML 1.2 document, in block style. A `bigint` is printed with all its digits.
 * Strings that would read back as another type are quoted: `"12"`, and, unless `quoteYaml11` is false, `"yes"` and
 * `"on"`. A `Map` keeps the order of its keys, even ones that look like numbers.
 *
 * The value may hold `Scalar` nodes, which are used as they are. A number scalar whose `source` is text that reads
 * back as the same number is printed as that text, so `1.50` and `3.14159265358979323846` keep their digits.
 */
export function valueToYaml(
  value: unknown,
  { indent = 2, shortFlow = false, quoteYaml11 = true }: ValueToYamlOptions = {},
): string {
  const document = new Document(value, {
    version: '1.2',
    compat: quoteYaml11 ? 'yaml-1.1' : null,
    customTags: keepNumbersAsWritten,
  });
  if (shortFlow) {
    visit(document, {
      Collection(_key, node) {
        if (fitsOnOneLine(node)) node.flow = true;
      },
    });
  }
  return document.toString(toStringOptions(indent));
}

/** Whether a collection holds only a few short scalars, and so reads well on one line. */
function fitsOnOneLine(node: YAMLMap | YAMLSeq): boolean {
  if (node.items.length === 0) return false;
  // Brackets and the space inside each.
  let width = 4;
  for (const item of node.items) {
    const parts = isPair(item) ? [item.key, item.value] : [item];
    for (const part of parts) {
      if (part !== null && !isScalar(part)) return false;
      const text = scalarText(part);
      if (text === null) return false;
      width += text.length + 2;
    }
    if (width > SHORT_FLOW_WIDTH) return false;
  }
  return true;
}

/** About as long as a scalar is printed, quotes included, or null for a multi-line string. */
function scalarText(node: Scalar | null): string | null {
  if (node === null) return 'null';
  const { value, source } = node;
  if (typeof value === 'string') return value.includes('\n') ? null : `"${value}"`;
  if (typeof source === 'string') return source;
  return String(value);
}
