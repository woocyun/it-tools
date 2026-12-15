import { isAlias, isMap, isPair, isScalar, isSeq, visit, type Alias, type Document, type Node } from 'yaml';

/**
 * The most values a document may hold once its aliases are expanded. A few lines of anchors that each repeat the one
 * before ("billion laughs") would otherwise expand to more values than fit in memory.
 */
export const MAX_EXPANDED_NODES = 100_000;

export type ExpandedSize = {
  /** Scalars, collections and keys once every alias is replaced by what it refers to. At most `MAX_SAFE_INTEGER`. */
  nodes: number;
  /** The alias whose expansion is largest, as an index into the text. 0 when there is no alias. */
  at: number;
  /** An alias refers to a node that contains it, so the expansion has no end. */
  circular: boolean;
};

/**
 * Counts the values a document would hold with its aliases expanded, without expanding them. Each node is counted
 * once and remembered, so this takes time in proportion to the text, however large the expansion.
 */
export function expandedSize(document: Document): ExpandedSize {
  const targets = aliasTargets(document);
  const sizes = new Map<unknown, number>();
  const inProgress = new Set<unknown>();
  let largest = { size: 0, at: 0 };
  let circular = false;

  function size(node: unknown): number {
    if (node === null || node === undefined) return 1;
    const known = sizes.get(node);
    if (known !== undefined) return known;
    if (inProgress.has(node)) {
      circular = true;
      return Infinity;
    }
    inProgress.add(node);
    let total = 1;
    if (isAlias(node)) {
      total = size(targets.get(node));
      if (total > largest.size) largest = { size: total, at: node.range?.[0] ?? 0 };
    } else if (isMap(node) || isSeq(node)) {
      for (const item of node.items) {
        total += isPair(item) ? size(item.key) + size(item.value) : size(item);
      }
    } else if (isPair(node)) {
      total = size(node.key) + size(node.value);
    }
    inProgress.delete(node);
    sizes.set(node, total);
    return total;
  }

  const nodes = size(document.contents as Node | null);
  return { nodes: Math.min(nodes, Number.MAX_SAFE_INTEGER), at: largest.at, circular };
}

const targetCache = new WeakMap<Document, Map<Alias, Node | undefined>>();

/**
 * What each alias in a document refers to: the latest node before it with that anchor, or `undefined` when there is
 * none. Found in one pass and remembered; the library's `Alias.resolve` searches the whole document for each alias.
 * The document must not be changed afterwards.
 */
export function aliasTargets(document: Document): Map<Alias, Node | undefined> {
  const cached = targetCache.get(document);
  if (cached) return cached;
  const targets = new Map<Alias, Node | undefined>();
  const anchors = new Map<string, Node>();
  // Nodes are visited before their contents, so an alias inside a node can refer to it, as in the library.
  visit(document, {
    Node(_key, node) {
      if (isAlias(node)) targets.set(node, anchors.get(node.source));
      else if ((isScalar(node) || isMap(node) || isSeq(node)) && node.anchor) anchors.set(node.anchor, node);
    },
  });
  targetCache.set(document, targets);
  return targets;
}

/** What an alias refers to, following aliases of aliases. Anything else is returned as it is. */
export function followAlias(node: unknown, document: Document): unknown {
  const targets = aliasTargets(document);
  let current = node;
  for (let hops = 0; isAlias(current) && hops < 100; hops++) current = targets.get(current);
  return current;
}
