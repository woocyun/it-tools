import { DESCRIPTIONS } from './descriptions';

/** Whether IANA registers a type, registered it but has since retired it, or never registered it. */
export type TypeStatus = 'registered' | 'deprecated' | 'unregistered';

export type MediaType = {
  /** Lowercase, such as `image/webp`. */
  type: string;
  status: TypeStatus;
  /** For a deprecated type, the type IANA says to use instead, if it names one. */
  replacement?: string;
  /** File name extensions without the point, the usual one first. */
  extensions: readonly string[];
  description?: string;
};

export type MediaTypeTable = {
  types: ReadonlyMap<string, MediaType>;
  /** Extension -> types that list it, the usual one first. */
  byExtension: ReadonlyMap<string, readonly MediaType[]>;
  /** Every type, sorted, for searching by part of a name. */
  all: readonly MediaType[];
  /** The day the data was downloaded, and when IANA last updated its registry. */
  date: string;
  ianaUpdated: string;
  mimeDbCommit: string;
};

/** The generated module's exports. */
export type MediaTypeData = {
  TYPES: Readonly<Record<string, readonly string[]>>;
  SHARED_EXTENSIONS: readonly string[];
  MEDIA_TYPE_DATA_DATE: string;
  IANA_UPDATED: string;
  MIME_DB_COMMIT: string;
};

const STATUS: Record<string, TypeStatus> = { r: 'registered', u: 'unregistered', d: 'deprecated' };

/** Builds the lookup table from the generated data. */
export function buildMediaTypeTable(data: MediaTypeData): MediaTypeTable {
  const types = new Map<string, MediaType>();
  const byExtension = new Map<string, MediaType[]>();
  for (const [top, chunks] of Object.entries(data.TYPES)) {
    for (const line of chunks.join('').split('\n')) {
      if (line === '') continue;
      const [subtype, flag, ...extensions] = line.split(' ');
      const type = `${top}/${subtype}`;
      const [status, replacement] = flag.split('>');
      const entry: MediaType = { type, status: STATUS[status], extensions };
      if (replacement) entry.replacement = replacement;
      const description = DESCRIPTIONS[type];
      if (description) entry.description = description;
      types.set(type, entry);
      for (const extension of extensions) byExtension.set(extension, [...(byExtension.get(extension) ?? []), entry]);
    }
  }
  for (const line of data.SHARED_EXTENSIONS.join('').split('\n')) {
    if (line === '') continue;
    const [extension, ...ordered] = line.split(' ');
    byExtension.set(
      extension,
      ordered.map((type) => types.get(type)!),
    );
  }
  return {
    types,
    byExtension,
    all: [...types.values()],
    date: data.MEDIA_TYPE_DATA_DATE,
    ianaUpdated: data.IANA_UPDATED,
    mimeDbCommit: data.MIME_DB_COMMIT,
  };
}

let cached: MediaTypeTable | null = null;

/**
 * The table, read from the generated module the first time it is needed. A `require` here (instead of an import at
 * the top) keeps the module from running until then.
 */
export function mediaTypeTable(): MediaTypeTable {
  if (!cached) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const data: MediaTypeData = require('./media-type-table');
    cached = buildMediaTypeTable(data);
  }
  return cached;
}

/** How a result matched the search. */
export type MatchKind = 'extension' | 'type' | 'partial';

export type Match = MediaType & {
  kind: MatchKind;
  /** For an extension match, whether this is the usual type for the extension (the first one listed). */
  usual?: boolean;
};

export type SearchResult = {
  /** What the query was read as. */
  query: { kind: 'extension'; extension: string } | { kind: 'type'; type: string } | { kind: 'empty' };
  matches: Match[];
  /** Matches past `limit` that are not in `matches`. */
  more: number;
};

/** The usual type for a file name or extension, such as `photo.JPG` or `.webp`, or null for none known. */
export function typeForExtension(table: MediaTypeTable, nameOrExtension: string): MediaType | null {
  const extension = readExtension(nameOrExtension);
  return extension ? (table.byExtension.get(extension)?.[0] ?? null) : null;
}

/** The extension part of an extension, `*.ext` pattern or file name, lowercase, or null when there is none. */
export function readExtension(text: string): string | null {
  const trimmed = text.trim().toLowerCase();
  const point = trimmed.lastIndexOf('.');
  const extension = point < 0 ? trimmed : trimmed.slice(point + 1);
  return /^[a-z0-9][a-z0-9_+-]*$/.test(extension) ? extension : null;
}

/** A media type as typed, lowercase and without parameters such as `; charset=utf-8`. */
export function readType(text: string): string {
  return text.split(';')[0].trim().toLowerCase();
}

export const SEARCH_LIMIT = 60;

/**
 * Searches by extension or by media type. A query with a slash or starting with a plus is a type or part of one
 * (`image/webp`, `font/`, `+json`): the exact type comes first, then types that start with it, then types that contain it. Anything else is
 * an extension, with or without its point (`.webp`, `WEBP`, `photo.jpg`): the types for that exact extension come
 * first, the usual one at the top, then types whose name contains the text, then extensions that start with it, then
 * descriptions with every word.
 */
export function searchMediaTypes(table: MediaTypeTable, query: string, limit = SEARCH_LIMIT): SearchResult {
  const trimmed = query.trim();
  if (trimmed === '') return { query: { kind: 'empty' }, matches: [], more: 0 };

  const matches: Match[] = [];
  const seen = new Set<string>();
  const add = (entry: MediaType, kind: MatchKind, usual?: boolean) => {
    if (seen.has(entry.type)) return;
    seen.add(entry.type);
    matches.push(usual === undefined ? { ...entry, kind } : { ...entry, kind, usual });
  };

  if (trimmed.includes('/') || trimmed.startsWith('+')) {
    const type = readType(trimmed);
    const exact = table.types.get(type);
    if (exact) add(exact, 'type');
    for (const entry of table.all) if (entry.type.startsWith(type)) add(entry, 'partial');
    for (const entry of table.all) if (entry.type.includes(type)) add(entry, 'partial');
    return finish({ kind: 'type', type }, matches, limit);
  }

  const words = trimmed.toLowerCase().split(/\s+/);
  const extension = words.length === 1 ? readExtension(trimmed) : null;
  if (extension) {
    (table.byExtension.get(extension) ?? []).forEach((entry, index) => add(entry, 'extension', index === 0));
    for (const entry of table.all) if (entry.type.split('/')[1] === extension) add(entry, 'type');
    for (const entry of table.all) if (entry.type.split('/')[1].includes(extension)) add(entry, 'partial');
    for (const [known, entries] of table.byExtension) {
      if (known !== extension && known.startsWith(extension)) for (const entry of entries) add(entry, 'partial');
    }
  }
  for (const entry of table.all) {
    const description = entry.description?.toLowerCase();
    if (description && words.every((word) => description.includes(word))) add(entry, 'partial');
  }
  return finish(extension ? { kind: 'extension', extension } : { kind: 'type', type: trimmed.toLowerCase() }, matches, limit);
}

function finish(query: SearchResult['query'], matches: Match[], limit: number): SearchResult {
  return { query, matches: matches.slice(0, limit), more: Math.max(0, matches.length - limit) };
}

/** The common types, by group, for an empty search. Types missing from the table are left out. */
export function commonTypes(
  table: MediaTypeTable,
  groups: readonly { title: string; types: readonly string[] }[],
): { title: string; types: MediaType[] }[] {
  return groups.map(({ title, types }) => ({
    title,
    types: types.map((type) => table.types.get(type)).filter((entry): entry is MediaType => entry !== undefined),
  }));
}

/** A short status line for a type, such as "IANA registered" or "Deprecated, use text/javascript". */
export function statusText(entry: MediaType): string {
  switch (entry.status) {
    case 'registered':
      return 'IANA registered';
    case 'unregistered':
      return 'Not registered, in common use';
    case 'deprecated':
      return entry.replacement ? `Deprecated, use ${entry.replacement}` : 'Deprecated or obsolete';
  }
}

/** Extensions as shown, with their points: `.jpg .jpeg .jpe`. */
export function extensionList(entry: MediaType): string {
  return entry.extensions.map((extension) => `.${extension}`).join(' ');
}
