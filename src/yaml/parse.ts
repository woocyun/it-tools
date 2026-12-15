import { isScalar, parseAllDocuments, visit, type Alias, type Scalar, type Document, type ScalarTag, type Tags, type YAMLError } from 'yaml';

import { aliasTargets, expandedSize, MAX_EXPANDED_NODES } from './aliases';

/**
 * Which YAML the text is read as.
 *
 * - `1.2` uses the YAML 1.2 core schema: only `true` and `false` are booleans, so `yes`, `no`, `on` and `off` are
 *   strings, and `0o17` is octal.
 * - `1.1` uses the YAML 1.1 types that many older files and tools still expect: `yes`, `no`, `on` and `off` are
 *   booleans, `017` is octal, `1:30` is base 60 and `2001-12-14` is a timestamp.
 *
 * A document that starts with a `%YAML 1.1` or `%YAML 1.2` directive is read as that version either way. Merge keys
 * (`<<: *base`) are understood in both.
 */
export type YamlVersion = '1.2' | '1.1';

export type YamlIssue = {
  message: string;
  /** Counted from 1. */
  line: number;
  /** Counted from 1, in characters. */
  column: number;
};

export type YamlParseResult =
  | {
      ok: true;
      /** One per document. Empty when the text has no content, such as only comments. */
      documents: Document.Parsed[];
      /** Problems that do not stop the text being read, such as repeated keys. In the order they appear. */
      warnings: YamlIssue[];
    }
  | { ok: false; error: YamlIssue; warnings: YamlIssue[] };

export type YamlParseOptions = {
  version?: YamlVersion;
};

/**
 * Reads every document in `text`.
 *
 * Integers are read as `bigint`, so a large one keeps every digit. Numbers keep the text they were written as, and
 * `stringifyYaml` prints them that way, so `1.50`, `0x1F` and `3.14159265358979323846` come out as written.
 *
 * Aliases are not expanded here: a document holds an alias as a pointer to its anchor, however large it would be
 * once expanded. A warning is added when expanding a document would make more than `MAX_EXPANDED_NODES` values.
 *
 * A key repeated in one mapping is a warning, not an error, so that the rest of the text can still be shown.
 */
export function parseYaml(text: string, { version = '1.2' }: YamlParseOptions = {}): YamlParseResult {
  // An empty list, with extra properties, when the text has no documents.
  const documents = [...parseAllDocuments(text, {
    version,
    intAsBigInt: true,
    merge: true,
    prettyErrors: false,
    // The library's check compares each key with every other one. Repeated keys are found below instead.
    uniqueKeys: false,
    customTags: keepNumbersAsWritten,
  })] as Document.Parsed[];

  const warnings: { issue: YamlIssue; at: number }[] = [];
  for (const document of documents) {
    for (const key of repeatedKeys(document)) {
      const at = key.range?.[0] ?? 0;
      warnings.push({ issue: { message: 'This key is repeated. The last value is used.', ...lineAndColumn(text, at) }, at });
    }
    for (const warning of document.warnings) warnings.push(issueAt(text, warning));
  }

  const failed = documents.find((document) => document.errors.length > 0);
  if (failed) {
    return { ok: false, error: issueAt(text, failed.errors[0]).issue, warnings: sorted(warnings) };
  }
  for (const document of documents) {
    const alias = unresolvedAlias(document);
    if (alias) {
      const message = `There is no anchor "&${alias.source}" before this alias.`;
      return { ok: false, error: { message, ...lineAndColumn(text, alias.range?.[0] ?? 0) }, warnings: sorted(warnings) };
    }
  }

  for (const document of documents) {
    const size = expandedSize(document);
    if (size.nodes > MAX_EXPANDED_NODES) {
      const message = size.circular
        ? 'This alias refers to the node it is in, so it would expand forever.'
        : `Expanding the aliases in this document would make more than ${MAX_EXPANDED_NODES.toLocaleString('en-US')} values.`;
      warnings.push({ issue: { message, ...lineAndColumn(text, size.at) }, at: size.at });
    }
  }
  return { ok: true, documents, warnings: sorted(warnings) };
}

function sorted(warnings: { issue: YamlIssue; at: number }[]): YamlIssue[] {
  return warnings.sort((a, b) => a.at - b.at).map(({ issue }) => issue);
}

function issueAt(text: string, error: YAMLError, message = sentence(error.message)) {
  const at = error.pos[0];
  return { issue: { message, ...lineAndColumn(text, at) }, at };
}

/**
 * Keys that appear earlier in the same mapping. Keys are compared by value, so `1` and `0x1` are the same key, but
 * `1` and `"1"` are not. Mappings and lists used as keys are not compared. Merge keys (`<<`) may repeat.
 */
function repeatedKeys(document: Document): Scalar[] {
  const repeated: Scalar[] = [];
  visit(document, {
    Map(_key, map) {
      const seen = new Set<string>();
      for (const { key } of map.items) {
        if (!isScalar(key) || typeof key.value === 'symbol') continue;
        const value: unknown = key.value;
        const id = `${typeof value}:${value instanceof Date ? value.toISOString() : String(value)}`;
        if (seen.has(id)) repeated.push(key);
        seen.add(id);
      }
    },
  });
  return repeated;
}

/** The library does not report an alias whose anchor is missing until the document is expanded. */
function unresolvedAlias(document: Document): Alias | undefined {
  for (const [alias, target] of aliasTargets(document)) if (!target) return alias;
  return undefined;
}

/** The library's messages are fragments, some with a trailing colon or naming its own token types. */
function sentence(message: string): string {
  const token = /^Unexpected [\w-]+ token in YAML stream: (".*")$/.exec(message);
  if (token) return `Unexpected ${token[1]}.`;
  if (message.startsWith('Missing closing')) return 'This string is not closed.';
  const trimmed = message.trim().replace(/[:.]$/, '');
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}.`;
}

/** An emoji counts as one column. CRLF, LF and CR each end a line. */
export function lineAndColumn(text: string, index: number): { line: number; column: number } {
  const lines = text.slice(0, index).split(/\r\n|\n|\r/);
  return { line: lines.length, column: Array.from(lines[lines.length - 1]).length + 1 };
}

/**
 * Number tags that print a parsed number as it was written, as long as it still means the same value. Without this a
 * float is printed from its double, and `3.14159265358979323846` would lose digits. Booleans and nulls already keep
 * their text.
 */
export function keepNumbersAsWritten(tags: Tags): Tags {
  const numberTags = tags.filter(
    (tag): tag is ScalarTag =>
      typeof tag !== 'string' && !tag.collection && !!(tag.identify?.(0) || tag.identify?.(BigInt(0))),
  );

  /**
   * The number `source` reads as, by the same rule the parser uses: the first number tag whose test matches. Any tag,
   * not only the one printing it: `1e3` and `1.0` are read as floats but printed by the integer tag, as their values are whole.
   */
  function read(source: string, asBigInt: boolean): unknown {
    const rule = numberTags.find((tag) => tag.test?.test(source));
    if (!rule) return undefined;
    const resolved = rule.resolve(source, () => {}, { intAsBigInt: asBigInt });
    return isScalar(resolved) ? resolved.value : resolved;
  }

  return tags.map((tag) => {
    if (!numberTags.includes(tag as ScalarTag) || !(tag as ScalarTag).stringify) return tag;
    const scalarTag = tag as ScalarTag;
    const original = scalarTag.stringify!;
    return {
      ...scalarTag,
      stringify(item, ...rest) {
        const { source, value } = item;
        if (
          typeof source === 'string' &&
          (typeof value === 'number' || typeof value === 'bigint') &&
          Object.is(read(source, typeof value === 'bigint'), value)
        ) {
          return source;
        }
        return original(item, ...rest);
      },
    } satisfies ScalarTag;
  });
}
