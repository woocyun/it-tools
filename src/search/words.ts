/**
 * Word-by-word text search, shared by the tools that filter a list as the user types.
 *
 * A query is split into lowercase words; an item matches when every word appears somewhere
 * in its searchable text, in any order. An empty query matches everything.
 */

/** The lowercase words of a search query, without empty ones. */
export function queryWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Whether every word appears in `text`, which must already be lowercase. */
export function matchesAllWords(text: string, words: readonly string[]): boolean {
  return words.every((word) => text.includes(word));
}
