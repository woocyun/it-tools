import { Document, isCollection, visit, type ToStringOptions } from 'yaml';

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

/**
 * Prints a JavaScript value as one YAML 1.2 document, in block style. A `bigint` is printed with all its digits.
 * Strings that would read back as another type, in YAML 1.2 or 1.1, are quoted: `"12"`, `"yes"`, `"on"`.
 */
export function valueToYaml(value: unknown, { indent = 2 }: { indent?: YamlIndent } = {}): string {
  return new Document(value, { version: '1.2', compat: 'yaml-1.1' }).toString(toStringOptions(indent));
}
