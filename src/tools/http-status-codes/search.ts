import { queryWords } from '@/search/words';

import { classNames, statusClass, type StatusClass, type StatusCode } from './codes';

/** A word of the query that is part of a code, such as `4`, `40`, `404`, or `4xx`. */
function codePrefix(word: string): string | null {
  const match = /^([1-5])(\d{0,2})(x{0,2})$/.exec(word);
  if (!match) return null;
  const [, first, digits, xs] = match;
  // `4x` and `4xx` name a class; `40x` names ten codes. An `x` may not come before a digit.
  if (1 + digits.length + xs.length > 3) return null;
  return first + digits;
}

function searchText(status: StatusCode): string {
  return [
    status.phrase,
    ...status.aliases,
    status.description,
    status.spec,
    status.origin ?? '',
    classNames[statusClass(status.code)],
  ]
    .join(' ')
    .toLowerCase();
}

/**
 * Codes matching a search query, in their original order. Every word of the query must
 * match: a word made of digits matches codes that start with it (`40` finds 400 to 409),
 * `4xx` matches a whole class, and any other word must appear in the code's phrase, other
 * names, description, specification or class. An empty query matches every code.
 */
export function searchCodes(codes: readonly StatusCode[], query: string): StatusCode[] {
  const words = queryWords(query);
  if (words.length === 0) return [...codes];
  return codes.filter((status) => {
    const code = String(status.code);
    let text: string | undefined;
    return words.every((word) => {
      const prefix = codePrefix(word);
      if (prefix !== null) return code.startsWith(prefix);
      text ??= searchText(status);
      return text.includes(word);
    });
  });
}

export type CodeGroup = { statusClass: StatusClass; title: string; codes: StatusCode[] };

/** Codes split by class, in class order, leaving out empty classes. */
export function groupByClass(codes: readonly StatusCode[]): CodeGroup[] {
  const groups: CodeGroup[] = [];
  for (const status of codes) {
    const cls = statusClass(status.code);
    let group = groups.find((candidate) => candidate.statusClass === cls);
    if (!group) {
      group = { statusClass: cls, title: `${cls}xx ${classNames[cls].toLowerCase()}`, codes: [] };
      groups.push(group);
    }
    group.codes.push(status);
  }
  return groups.sort((a, b) => a.statusClass - b.statusClass);
}
