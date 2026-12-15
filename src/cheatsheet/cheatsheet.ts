/**
 * Data model and search for cheatsheets: reference lists of short snippets (commands,
 * patterns, values) grouped into sections, each with a one-line explanation.
 *
 * The screen side is `CheatsheetList` in `src/components/cheatsheet-list.tsx`.
 */

import { matchesAllWords, queryWords } from '@/search/words';

export type CheatsheetEntry = {
  /** The snippet itself, copied when tapped. Placeholders are marked (see `splitPlaceholders`). */
  command: string;
  /** One line saying what it does. Text between backticks is shown as code. */
  description: string;
  /** Shown in a warning color, for snippets that discard work or rewrite history. Backticks mark code, as in `description`. */
  warning?: string;
  /** A short worked example, shown on its own line under the description. Backticks mark code, as in `description`. */
  example?: string;
  /** Extra lowercase words that should find this entry in search. */
  keywords?: readonly string[];
};

export type CheatsheetSection<E extends CheatsheetEntry = CheatsheetEntry> = {
  title: string;
  entries: readonly E[];
};

/** A run of text, marked when it is code or a placeholder to be replaced. */
export type Segment = { text: string; kind: 'text' | 'code' | 'placeholder' };

/** Placeholders written as a lowercase name in angle brackets, such as `<branch>` or `<old-name>`. */
export const anglePlaceholder = /<[a-z][a-z0-9-]*>/g;

/**
 * Splits a snippet into plain code and placeholders. With `pattern` null nothing is a
 * placeholder, for cheatsheets whose snippets use angle brackets literally.
 */
export function splitPlaceholders(code: string, pattern: RegExp | null = anglePlaceholder): Segment[] {
  if (!pattern) return code ? [{ text: code, kind: 'code' }] : [];
  const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
  const segments: Segment[] = [];
  let last = 0;
  for (const match of code.matchAll(global)) {
    if (match[0] === '') continue;
    if (match.index > last) segments.push({ text: code.slice(last, match.index), kind: 'code' });
    segments.push({ text: match[0], kind: 'placeholder' });
    last = match.index + match[0].length;
  }
  if (last < code.length) segments.push({ text: code.slice(last), kind: 'code' });
  return segments;
}

/** Splits a description into plain text and the code between backticks, with placeholders marked. */
export function splitDescription(description: string, pattern: RegExp | null = anglePlaceholder): Segment[] {
  return description.split('`').flatMap((part, index): Segment[] => {
    if (part === '') return [];
    return index % 2 === 1 ? splitPlaceholders(part, pattern) : [{ text: part, kind: 'text' }];
  });
}

function searchText(section: CheatsheetSection<CheatsheetEntry>, entry: CheatsheetEntry): string {
  return [section.title, entry.command, entry.description.replaceAll('`', ''), (entry.warning ?? '').replaceAll('`', ''), (entry.example ?? '').replaceAll('`', ''), ...(entry.keywords ?? [])]
    .join('\n')
    .toLowerCase();
}

/** A section's entries with their search text worked out once. */
export type IndexedSection<E extends CheatsheetEntry = CheatsheetEntry> = CheatsheetSection<E> & {
  searchTexts: readonly string[];
};

export function indexSections<E extends CheatsheetEntry>(sections: readonly CheatsheetSection<E>[]): IndexedSection<E>[] {
  return sections.map((section) => ({
    ...section,
    searchTexts: section.entries.map((entry) => searchText(section, entry)),
  }));
}

/**
 * The sections whose entries match a query, keeping only the matching entries and leaving
 * out sections with none. Every word of the query must appear in the entry's command,
 * description, warning, example, keywords or section title. An empty query keeps everything.
 */
export function filterSections<E extends CheatsheetEntry>(
  sections: readonly IndexedSection<E>[],
  query: string,
): CheatsheetSection<E>[] {
  const words = queryWords(query);
  if (words.length === 0) return sections.map(({ title, entries }) => ({ title, entries }));
  return sections.flatMap(({ title, entries, searchTexts }) => {
    const found = entries.filter((_, index) => matchesAllWords(searchTexts[index], words));
    return found.length > 0 ? [{ title, entries: found }] : [];
  });
}
