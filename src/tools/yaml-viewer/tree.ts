import { isAlias, isMap, isScalar, isSeq, type Document, type Node } from 'yaml';

import { followAlias } from '@/yaml/aliases';

/** The most entries listed at one level. Laying out many more rows holds up the screen. */
export const MAX_ENTRIES = 200;

/** The longest string shown in full in an entry. */
const MAX_TEXT = 60;

export type TreeEntry = {
  /** The key, the item's position such as `[0]`, or `Document 1`. */
  label: string;
  /** What the value is, such as `Mapping, 3 keys` or `"some text"`. */
  detail: string;
  /** It is a mapping or list, or an alias of one, and can be opened. */
  openable: boolean;
};

export type TreeLevel = {
  /** The part of the requested path that still leads somewhere, after the text has changed. */
  path: number[];
  /** The label of each step of `path`. */
  crumbs: string[];
  /** At most `MAX_ENTRIES`. */
  entries: TreeEntry[];
  total: number;
};

type Container =
  | { type: 'documents'; documents: readonly Document[] }
  | { type: 'node'; node: Node; document: Document };

/**
 * One level of the structure of `documents`: the documents themselves when there are several, then the entries of
 * each mapping or list. `path` lists the index of the entry opened at each level. Aliases are followed only when
 * opened, so a document with many aliases is not expanded.
 *
 * `crumbs`, the labels `path` was opened by, keep the text's changes from opening something else: the path stops
 * at the first entry whose label is no longer the same.
 */
export function treeLevel(
  documents: readonly Document[],
  path: readonly number[],
  crumbs?: readonly string[],
): TreeLevel {
  let container: Container | undefined =
    documents.length === 1 ? nodeContainer(documents[0].contents, documents[0]) : { type: 'documents', documents };
  const validPath: number[] = [];
  const validCrumbs: string[] = [];

  for (const [step, index] of path.entries()) {
    if (!container) break;
    const child = childAt(container, index);
    if (!child || (crumbs && crumbs[step] !== child.label)) break;
    const next = nodeContainer(child.node, child.document);
    if (!next) break;
    validPath.push(index);
    validCrumbs.push(child.label);
    container = next;
  }

  if (!container) return { path: [], crumbs: [], entries: [], total: 0 };
  const total = container.type === 'documents' ? container.documents.length : (container.node as { items: unknown[] }).items.length;
  const entries: TreeEntry[] = [];
  for (let index = 0; index < Math.min(total, MAX_ENTRIES); index++) {
    const child = childAt(container, index)!;
    const target = followAlias(child.node, child.document);
    entries.push({
      label: child.label,
      detail: describe(child.node, child.document),
      openable: isMap(target) || isSeq(target),
    });
  }
  return { path: validPath, crumbs: validCrumbs, entries, total };
}

function nodeContainer(node: unknown, document: Document): Container | undefined {
  const target = followAlias(node, document);
  return isMap(target) || isSeq(target) ? { type: 'node', node: target, document } : undefined;
}

function childAt(container: Container, index: number): { label: string; node: unknown; document: Document } | undefined {
  if (container.type === 'documents') {
    const document = container.documents[index];
    return document && { label: `Document ${index + 1}`, node: document.contents, document };
  }
  const { node, document } = container;
  if (isMap(node)) {
    const pair = node.items[index];
    return pair && { label: keyLabel(pair.key), node: pair.value, document };
  }
  if (isSeq(node)) {
    if (index >= node.items.length) return undefined;
    return { label: `[${index}]`, node: node.items[index], document };
  }
  return undefined;
}


function keyLabel(key: unknown): string {
  if (key === null || key === undefined) return 'null';
  if (isScalar(key)) {
    // A merge key's value is a symbol.
    return typeof key.value === 'symbol' ? (key.value.description ?? '<<') : scalarText(key.value, key.source, false);
  }
  if (isAlias(key)) return `*${key.source}`;
  if (isMap(key)) return '{ mapping }';
  if (isSeq(key)) return '[ list ]';
  return String(key);
}

function describe(node: unknown, document: Document): string {
  const parts: string[] = [];
  if (isAlias(node)) {
    parts.push(`*${node.source}`);
    const target = followAlias(node, document);
    if (target !== undefined) parts.push(summary(target));
    return parts.join(' → ');
  }
  const props = [];
  if (node && typeof node === 'object' && 'anchor' in node && typeof node.anchor === 'string') props.push(`&${node.anchor}`);
  if (node && typeof node === 'object' && 'tag' in node && typeof node.tag === 'string') props.push(shortTag(node.tag));
  return [...props, summary(node)].join(' ');
}

function summary(node: unknown): string {
  if (isMap(node)) {
    const count = node.items.length;
    return count === 0 ? 'Empty mapping' : `Mapping, ${count} ${count === 1 ? 'key' : 'keys'}`;
  }
  if (isSeq(node)) {
    const count = node.items.length;
    return count === 0 ? 'Empty list' : `List, ${count} ${count === 1 ? 'item' : 'items'}`;
  }
  if (isScalar(node)) return scalarText(node.value, node.source, true);
  if (node === null || node === undefined) return 'null';
  return String(node);
}

/** A value as it can be read in one line. Strings are quoted when `quote` is set; numbers keep their digits. */
function scalarText(value: unknown, source: string | undefined, quote: boolean): string {
  if (typeof value === 'string') {
    const lines = value.split('\n');
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    let first = shorten(lines[0]);
    if (lines.length > 1 && first === lines[0]) first += '…';
    const text = quote ? `"${first}"` : first;
    return lines.length > 1 ? `${text} (${lines.length} lines)` : text;
  }
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') {
    return source !== undefined && source !== '' ? shorten(source) : String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return `Binary, ${value.length} bytes`;
  return shorten(String(value));
}

function shorten(text: string): string {
  const characters = Array.from(text.slice(0, 2 * MAX_TEXT + 2));
  return characters.length > MAX_TEXT ? `${characters.slice(0, MAX_TEXT).join('')}…` : text;
}

function shortTag(tag: string): string {
  return tag.startsWith('tag:yaml.org,2002:') ? `!!${tag.slice('tag:yaml.org,2002:'.length)}` : tag;
}
