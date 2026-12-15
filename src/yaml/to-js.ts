import { type Document } from 'yaml';

import { expandedSize, MAX_EXPANDED_NODES } from './aliases';

export type ToJsResult = { ok: true; value: unknown } | { ok: false; message: string };

export type ToJsOptions = {
  /**
   * Gives mappings as `Map`s that keep each key as it was read (a number, `null`, a list) and the order of the keys,
   * instead of objects whose keys are strings. Integer-like keys of an object would otherwise come first.
   */
  mapAsMap?: boolean;
  /**
   * Gives every integer as a `bigint`, even small ones, so integers stay apart from floats: `1` is `1n` and `1.0` is
   * `1`. Otherwise integers that fit in a `number` exactly are numbers.
   */
  bigInts?: boolean;
};

/**
 * A document from `parseYaml` as plain JavaScript values, with aliases expanded and merge keys applied.
 *
 * Integers that fit in a `number` exactly are numbers; larger ones stay `bigint`, so no digit is lost. Mapping keys
 * that are not strings, such as `1` or `[a, b]`, become strings, unless `mapAsMap` is set. With `bigInts`, every
 * integer is a `bigint`.
 *
 * Fails instead of expanding a document whose aliases would make more than `MAX_EXPANDED_NODES` values.
 */
export function yamlToJs(document: Document, { mapAsMap = false, bigInts = false }: ToJsOptions = {}): ToJsResult {
  const size = expandedSize(document);
  if (size.circular) return { ok: false, message: 'An alias refers to the node it is in, so it cannot be expanded.' };
  if (size.nodes > MAX_EXPANDED_NODES) {
    return {
      ok: false,
      message: `Expanding the aliases would make more than ${MAX_EXPANDED_NODES.toLocaleString('en-US')} values.`,
    };
  }
  const value: unknown = document.toJS({
    mapAsMap,
    // Checked above, more precisely than the library's own count.
    maxAliasCount: -1,
    reviver: (_key, item) => (!bigInts && typeof item === 'bigint' && isSafe(item) ? Number(item) : item),
  });
  return { ok: true, value };
}

function isSafe(value: bigint): boolean {
  return value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER);
}
