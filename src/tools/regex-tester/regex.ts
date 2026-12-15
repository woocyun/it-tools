/** The flags the tool offers, in the order JavaScript writes them. */
export type RegexFlags = {
  /** `g`: find every match, not only the first. */
  global: boolean;
  /** `i` */
  ignoreCase: boolean;
  /** `m`: `^` and `$` match at line breaks. */
  multiline: boolean;
  /** `s`: `.` matches line breaks too. */
  dotAll: boolean;
  /** `u`: the pattern is read as code points, and `\p{…}` works. */
  unicode: boolean;
  /** `y`: each match must start where the previous one ended. */
  sticky: boolean;
};

const LETTERS: readonly [keyof RegexFlags, string][] = [
  ['global', 'g'],
  ['ignoreCase', 'i'],
  ['multiline', 'm'],
  ['dotAll', 's'],
  ['unicode', 'u'],
  ['sticky', 'y'],
];

/** The flags as JavaScript writes them after a regex literal, such as `gi`. */
export function flagLetters(flags: RegexFlags): string {
  return LETTERS.filter(([key]) => flags[key])
    .map(([, letter]) => letter)
    .join('');
}

/**
 * The flags named by letters such as `gi`, as when another tool opens this one with a pattern.
 * Letters the tool has no switch for (such as `d`) are left out.
 */
export function parseFlagLetters(letters: string): RegexFlags {
  return Object.fromEntries(LETTERS.map(([key, letter]) => [key, letters.includes(letter)])) as RegexFlags;
}

export type Compiled = { ok: true; regex: RegExp; literal: string } | { ok: false; error: string };

/**
 * Builds the regex, or gives the engine's reason for refusing it.
 *
 * The `d` flag is added so that matches carry the position of each group. It changes nothing else.
 */
export function compileRegex(pattern: string, flags: RegexFlags): Compiled {
  const letters = flagLetters(flags);
  try {
    const regex = new RegExp(pattern, `d${letters}`);
    return { ok: true, regex, literal: `/${regex.source}/${letters}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export type Group = {
  /** Groups are numbered from 1 in the order their opening parentheses appear. */
  number: number | null;
  name: string | null;
  /** `undefined` when the group did not take part in the match. */
  value: string | undefined;
  /** Start and end, as for `Match`. Absent when the group did not take part. */
  start?: number;
  end?: number;
};

export type Match = {
  value: string;
  /** Index of the first UTF-16 code unit of the match, counted from 0. */
  start: number;
  /** Index just past the match: `end - start` is its length. */
  end: number;
  groups: Group[];
};

export type MatchResult = {
  matches: Match[];
  /** There are more matches than the limit. */
  limited: boolean;
};

/** Laying out more matches than this, each with its groups, holds up the screen. */
export const MATCH_LIMIT = 100;

/**
 * The matches of a regex in a text, as `matchAll` finds them with the `g` flag, or the first one without it.
 *
 * After an empty match the search moves on by one character, so a pattern such as `a*` ends.
 */
export function findMatches(regex: RegExp, text: string, limit = MATCH_LIMIT): MatchResult {
  // A copy, so the caller's regex keeps its `lastIndex`.
  const copy = new RegExp(regex.source, regex.flags);
  const names = captureNames(regex.source);
  const matches: Match[] = [];
  if (!copy.global) {
    const found = copy.exec(text);
    return { matches: found ? [toMatch(found, names)] : [], limited: false };
  }
  for (;;) {
    const found = copy.exec(text);
    if (!found) return { matches, limited: false };
    if (matches.length === limit) return { matches, limited: true };
    matches.push(toMatch(found, names));
    if (found[0] === '') copy.lastIndex = nextIndex(text, copy.lastIndex, copy.unicode);
  }
}

/** The index after the character at `index`. With the `u` flag a character can be two code units. */
function nextIndex(text: string, index: number, unicode: boolean): number {
  if (unicode && index + 1 < text.length) {
    const high = text.charCodeAt(index);
    const low = text.charCodeAt(index + 1);
    if (high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff) return index + 2;
  }
  return index + 1;
}

function toMatch(found: RegExpExecArray, names: (string | null)[] | null): Match {
  const indices = found.indices;
  const named = found.groups ?? {};
  const groups: Group[] = [];
  // Name the numbered groups if reading the pattern found the same groups as the engine.
  const nameable =
    names !== null &&
    names.length === found.length - 1 &&
    sameNames(names.filter((name) => name !== null), Object.keys(named));
  for (let number = 1; number < found.length; number++) {
    groups.push(withPosition({ number, name: nameable ? names[number - 1] : null, value: found[number] }, indices?.[number]));
  }
  if (!nameable) {
    for (const name of Object.keys(named)) {
      groups.push(withPosition({ number: null, name, value: named[name] }, indices?.groups?.[name]));
    }
  }
  return { value: found[0], start: found.index, end: found.index + found[0].length, groups };
}

function withPosition(group: Group, position: [number, number] | undefined): Group {
  return group.value === undefined || !position ? group : { ...group, start: position[0], end: position[1] };
}

function sameNames(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((name) => b.includes(name));
}

/**
 * The name of each capturing group in a pattern, or `null` for an unnamed one, in group number order.
 * Gives `null` overall for a pattern it cannot read.
 */
export function captureNames(source: string): (string | null)[] | null {
  const names: (string | null)[] = [];
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '\\') {
      i++;
    } else if (inClass) {
      if (char === ']') inClass = false;
    } else if (char === '[') {
      inClass = true;
    } else if (char === '(') {
      if (source[i + 1] !== '?') {
        names.push(null);
      } else if (source[i + 2] === '<' && source[i + 3] !== '=' && source[i + 3] !== '!') {
        const close = source.indexOf('>', i + 3);
        if (close === -1) return null;
        names.push(source.slice(i + 3, close));
        i = close;
      }
    }
  }
  return names;
}

/** The text with each match replaced, using `$1`, `$<name>`, `$&` and the other patterns of `String.replace`. */
export function replaceMatches(regex: RegExp, text: string, replacement: string): string {
  // A fresh copy: with the `y` flag and no `g`, `replace` would start at the regex's `lastIndex`.
  return text.replace(new RegExp(regex.source, regex.flags), replacement);
}

export type Segment = {
  text: string;
  /** Index of the match this part of the text belongs to, or `null` between matches. */
  match: number | null;
};

/**
 * The text cut into parts between and inside matches, for highlighting. Empty matches have no part.
 * Only the first `maxLength` code units are kept; laying out much more holds up the screen.
 */
export function segments(text: string, matches: readonly Match[], maxLength = 20_000): { parts: Segment[]; cut: boolean } {
  let length = Math.min(text.length, maxLength);
  // Do not cut a character that is written as two code units in half.
  const last = text.charCodeAt(length - 1);
  if (length < text.length && last >= 0xd800 && last <= 0xdbff) length--;
  const parts: Segment[] = [];
  let at = 0;
  matches.forEach((match, index) => {
    const start = Math.min(match.start, length);
    const end = Math.min(match.end, length);
    if (start < at || end <= start) return;
    if (start > at) parts.push({ text: text.slice(at, start), match: null });
    parts.push({ text: text.slice(start, end), match: index });
    at = end;
  });
  if (at < length) parts.push({ text: text.slice(at, length), match: null });
  return { parts, cut: length < text.length };
}
