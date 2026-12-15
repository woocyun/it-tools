import type { JsonArray, JsonNode, JsonObject } from './parse';

export type Indent = '2' | '4' | 'tab';

export type PrintOptions = {
  /** What to indent each level with, or null to put everything on one line with no spaces. */
  indent: Indent | null;
  /** Sort the keys of every object. Keys that appear twice stay in the order they were in. */
  sortKeys: boolean;
};

const INDENTS: Readonly<Record<Indent, string>> = { '2': '  ', '4': '    ', tab: '\t' };

/**
 * Indentation grows with the square of the depth: 20,000 nested brackets
 * would indent to 800 million characters, more than the app has memory for.
 */
export const MAX_INDENTED_LENGTH = 10_000_000;

type Frame = {
  node: JsonArray | JsonObject;
  /** Positions of the members in the order to print them, or null for the order they are in. */
  order: number[] | null;
  next: number;
};

/**
 * Writes a JSON value out again. Only whitespace and, when asked, the order of
 * keys differ from what was read.
 *
 * Returns null if the result would be longer than `MAX_INDENTED_LENGTH`. That
 * cannot happen without an indent, where the result is never longer than the
 * input.
 */
export function printJson(root: JsonNode, { indent, sortKeys }: PrintOptions): string | null {
  const unit = indent === null ? '' : INDENTS[indent];
  const colon = indent === null ? ':' : ': ';
  const parts: string[] = [];
  const open: Frame[] = [];
  let length = 0;

  function write(part: string) {
    parts.push(part);
    length += part.length;
  }

  function startLine() {
    if (indent !== null) write('\n' + unit.repeat(open.length));
  }

  function writeValue(node: JsonNode) {
    if (typeof node === 'string') {
      write(node);
    } else if (node.values.length === 0) {
      write(node.type === 'array' ? '[]' : '{}');
    } else {
      write(node.type === 'array' ? '[' : '{');
      open.push({ node, order: sortKeys && node.type === 'object' ? sortedOrder(node.keys) : null, next: 0 });
    }
  }

  writeValue(root);
  while (open.length > 0) {
    if (indent !== null && length > MAX_INDENTED_LENGTH) return null;
    const frame = open[open.length - 1];
    const { node, order } = frame;
    if (frame.next === node.values.length) {
      open.pop();
      startLine();
      write(node.type === 'array' ? ']' : '}');
      continue;
    }
    if (frame.next > 0) write(',');
    startLine();
    const position = order ? order[frame.next] : frame.next;
    frame.next += 1;
    if (node.type === 'object') write(node.keys[position] + colon);
    writeValue(node.values[position]);
  }
  return parts.join('');
}

/** Sorts by UTF-16 code unit, so the order does not depend on the device's language. */
function sortedOrder(keys: readonly string[]): number[] {
  const names = keys.map(keyName);
  return names
    .map((_, position) => position)
    .sort((a, b) => (names[a] < names[b] ? -1 : names[a] > names[b] ? 1 : a - b));
}

/** The key that the source text stands for, with its escapes read. */
function keyName(source: string): string {
  return source.includes('\\') ? (JSON.parse(source) as string) : source.slice(1, -1);
}
