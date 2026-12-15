import {
  captureNames,
  compileRegex,
  findMatches,
  flagLetters,
  parseFlagLetters,
  replaceMatches,
  segments,
  type RegexFlags,
} from './regex';

const NONE: RegexFlags = {
  global: false,
  ignoreCase: false,
  multiline: false,
  dotAll: false,
  unicode: false,
  sticky: false,
};
const GLOBAL: RegexFlags = { ...NONE, global: true };

function compile(pattern: string, flags: RegexFlags = GLOBAL): RegExp {
  const compiled = compileRegex(pattern, flags);
  if (!compiled.ok) throw new Error(compiled.error);
  return compiled.regex;
}

/** Start, end and value of each match. */
function found(pattern: string, text: string, flags: RegexFlags = GLOBAL) {
  return findMatches(compile(pattern, flags), text).matches.map(({ start, end, value }) => [start, end, value]);
}

describe('flagLetters', () => {
  it('writes the flags in the usual order', () => {
    expect(flagLetters(NONE)).toBe('');
    expect(flagLetters({ global: true, ignoreCase: true, multiline: true, dotAll: true, unicode: true, sticky: true })).toBe(
      'gimsuy',
    );
    expect(flagLetters({ ...NONE, sticky: true, ignoreCase: true })).toBe('iy');
  });
});

describe('parseFlagLetters', () => {
  it('reads the letters back into switches', () => {
    expect(parseFlagLetters('')).toEqual(NONE);
    expect(parseFlagLetters('gu')).toEqual({ ...NONE, global: true, unicode: true });
    expect(flagLetters(parseFlagLetters('yigsmu'))).toBe('gimsuy');
  });

  it('ignores letters it has no switch for', () => {
    expect(parseFlagLetters('dvx')).toEqual(NONE);
  });
});

describe('compileRegex', () => {
  it('builds the regex and its literal', () => {
    const compiled = compileRegex('a/b', { ...NONE, global: true, ignoreCase: true });
    expect(compiled.ok && compiled.literal).toBe('/a\\/b/gi');
    expect(compiled.ok && compiled.regex.hasIndices).toBe(true);
  });

  it('gives the engine message for an invalid pattern', () => {
    for (const [pattern, flags] of [
      ['(', NONE],
      ['a**', NONE],
      ['[b-a]', NONE],
      ['(?<a>x)(?<a>y)', NONE],
      ['\\p{Nope}', { ...NONE, unicode: true }],
    ] as const) {
      const compiled = compileRegex(pattern, flags);
      expect(compiled.ok).toBe(false);
      expect(!compiled.ok && compiled.error.length).toBeGreaterThan(0);
    }
  });

  it('accepts what only the unicode flag allows', () => {
    expect(compileRegex('\\p{L}', NONE).ok).toBe(true);
    expect(found('\\p{L}+', 'héllo1', { ...GLOBAL, unicode: true })).toEqual([[0, 5, 'héllo']]);
  });
});

describe('findMatches', () => {
  it('finds every match with the global flag', () => {
    expect(found('o', 'foo boo')).toEqual([
      [1, 2, 'o'],
      [2, 3, 'o'],
      [5, 6, 'o'],
      [6, 7, 'o'],
    ]);
  });

  it('finds only the first match without it', () => {
    expect(found('o+', 'foo boo', NONE)).toEqual([[1, 3, 'oo']]);
    expect(found('x', 'foo', NONE)).toEqual([]);
  });

  it('applies the other flags', () => {
    expect(found('^b', 'a\nb')).toEqual([]);
    expect(found('^b', 'a\nb', { ...GLOBAL, multiline: true })).toEqual([[2, 3, 'b']]);
    expect(found('a.b', 'a\nb')).toEqual([]);
    expect(found('a.b', 'a\nb', { ...GLOBAL, dotAll: true })).toEqual([[0, 3, 'a\nb']]);
    expect(found('A', 'a', { ...GLOBAL, ignoreCase: true })).toEqual([[0, 1, 'a']]);
  });

  it('stops at a gap with the sticky flag', () => {
    expect(found('a', 'aaba', { ...GLOBAL, sticky: true })).toEqual([
      [0, 1, 'a'],
      [1, 2, 'a'],
    ]);
    expect(found('b', 'ab', { ...NONE, sticky: true })).toEqual([]);
    expect(found('a', 'ab', { ...NONE, sticky: true })).toEqual([[0, 1, 'a']]);
  });

  it('moves past empty matches', () => {
    expect(found('a*', 'baaac')).toEqual([
      [0, 0, ''],
      [1, 4, 'aaa'],
      [4, 4, ''],
      [5, 5, ''],
    ]);
    expect(found('', '')).toEqual([[0, 0, '']]);
    expect(found('\\b', 'ab cd').map(([start]) => start)).toEqual([0, 2, 3, 5]);
  });

  it('moves past a whole character after an empty match with the unicode flag', () => {
    expect(found('', '😀').map(([start]) => start)).toEqual([0, 1, 2]);
    expect(found('', '😀', { ...GLOBAL, unicode: true }).map(([start]) => start)).toEqual([0, 2]);
  });

  it('finds the same matches as matchAll', () => {
    const cases: [string, string, string][] = [
      ['a*?', 'aab', 'g'],
      ['(?:)', 'x\ny', 'gm'],
      ['^', 'a\nb\n', 'gm'],
      ['$', 'a\nb\n', 'gm'],
      ['\\w*', 'one, two', 'g'],
      ['(?<=a)b*', 'abab', 'g'],
      ['.', 'a😀b', 'gu'],
      ['.', 'a😀b', 'g'],
      ['x*', 'xx', 'gy'],
    ];
    for (const [pattern, text, letters] of cases) {
      const flags: RegexFlags = {
        global: letters.includes('g'),
        ignoreCase: letters.includes('i'),
        multiline: letters.includes('m'),
        dotAll: letters.includes('s'),
        unicode: letters.includes('u'),
        sticky: letters.includes('y'),
      };
      const expected = [...text.matchAll(new RegExp(pattern, letters))].map((match) => [
        match.index,
        match.index + match[0].length,
        match[0],
      ]);
      expect(found(pattern, text, flags)).toEqual(expected);
    }
  });

  it('stops at the limit and says so', () => {
    const regex = compile('a');
    const many = findMatches(regex, 'a'.repeat(150), 100);
    expect(many.matches).toHaveLength(100);
    expect(many.limited).toBe(true);
    expect(many.matches[99].start).toBe(99);

    const exactly = findMatches(regex, 'a'.repeat(100), 100);
    expect(exactly.matches).toHaveLength(100);
    expect(exactly.limited).toBe(false);

    const empty = findMatches(compile('x*'), 'a'.repeat(500), 100);
    expect(empty.matches).toHaveLength(100);
    expect(empty.limited).toBe(true);
  });

  it('leaves the regex it was given alone', () => {
    const regex = compile('a');
    regex.lastIndex = 2;
    findMatches(regex, 'aaaa');
    expect(regex.lastIndex).toBe(2);
    expect(findMatches(regex, 'aaaa').matches).toHaveLength(4);
  });

  it('gives numbered and named groups with their positions', () => {
    const [match] = findMatches(compile('(?<year>\\d{4})-(\\d\\d)(?:-(?<day>\\d\\d))?(x)?', NONE), 'on 2024-05!').matches;
    expect(match).toEqual({
      value: '2024-05',
      start: 3,
      end: 10,
      groups: [
        { number: 1, name: 'year', value: '2024', start: 3, end: 7 },
        { number: 2, name: null, value: '05', start: 8, end: 10 },
        { number: 3, name: 'day', value: undefined },
        { number: 4, name: null, value: undefined },
      ],
    });
  });

  it('numbers nested groups by their opening parenthesis', () => {
    const [match] = findMatches(compile('((a)(b))', NONE), 'ab').matches;
    expect(match.groups.map(({ number, value }) => [number, value])).toEqual([
      [1, 'ab'],
      [2, 'a'],
      [3, 'b'],
    ]);
  });

  it('gives a group that took part with an empty value', () => {
    const [match] = findMatches(compile('a(b*)', NONE), 'a').matches;
    expect(match.groups).toEqual([{ number: 1, name: null, value: '', start: 1, end: 1 }]);
  });
});

describe('captureNames', () => {
  it('finds capturing groups and their names', () => {
    expect(captureNames('')).toEqual([]);
    expect(captureNames('(a)(?:b)(?<c>d)(?=e)(?!f)(?<=g)(?<!h)(i)')).toEqual([null, 'c', null]);
  });

  it('skips escaped parentheses and those in a class', () => {
    expect(captureNames('\\((a)\\)[(][\\](]')).toEqual([null]);
    expect(captureNames('[^]](b)')).toEqual([null]);
    expect(captureNames('\\\\(a)')).toEqual([null]);
  });

  it('gives up on a name with no end', () => {
    expect(captureNames('(?<a')).toBeNull();
  });
});

describe('replaceMatches', () => {
  it('supports the standard substitution patterns', () => {
    const regex = compile('(?<word>b)(c)?', NONE);
    expect(replaceMatches(regex, 'abd', "[$1|$<word>|$&|$`|$'|$$|$2]")).toBe('a[b|b|b|a|d|$|]d');
  });

  it('replaces every match with the global flag and only the first without it', () => {
    expect(replaceMatches(compile('o'), 'foo', '0')).toBe('f00');
    expect(replaceMatches(compile('o', NONE), 'foo', '0')).toBe('f0o');
    expect(replaceMatches(compile('x*'), 'ab', '-')).toBe('-a-b-');
  });

  it('does not depend on the last index of a sticky regex', () => {
    const regex = compile('a', { ...NONE, sticky: true });
    regex.lastIndex = 1;
    expect(replaceMatches(regex, 'ab', 'x')).toBe('xb');
  });
});

describe('segments', () => {
  it('cuts the text at the matches', () => {
    const { matches } = findMatches(compile('o+'), 'foo boo!');
    expect(segments('foo boo!', matches)).toEqual({
      parts: [
        { text: 'f', match: null },
        { text: 'oo', match: 0 },
        { text: ' b', match: null },
        { text: 'oo', match: 1 },
        { text: '!', match: null },
      ],
      cut: false,
    });
  });

  it('leaves out empty matches', () => {
    const { matches } = findMatches(compile('a*'), 'baa');
    expect(segments('baa', matches).parts).toEqual([
      { text: 'b', match: null },
      { text: 'aa', match: 1 },
    ]);
    expect(segments('', [])).toEqual({ parts: [], cut: false });
  });

  it('keeps only the start of a long text, without cutting a character in half', () => {
    const { matches } = findMatches(compile('b+'), 'aabbb');
    expect(segments('aabbb', matches, 3)).toEqual({
      parts: [
        { text: 'aa', match: null },
        { text: 'b', match: 0 },
      ],
      cut: true,
    });
    expect(segments('a😀', [], 2)).toEqual({ parts: [{ text: 'a', match: null }], cut: true });
  });
});
