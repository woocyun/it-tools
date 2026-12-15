import { matchesAllWords, queryWords } from './words';

describe('queryWords', () => {
  it('splits on any whitespace and lowercases', () => {
    expect(queryWords('  Git\tSTASH  pop\n')).toEqual(['git', 'stash', 'pop']);
    expect(queryWords('   ')).toEqual([]);
  });
});

describe('matchesAllWords', () => {
  it('needs every word, in any order', () => {
    expect(matchesAllWords('undo the last commit', ['last', 'undo'])).toBe(true);
    expect(matchesAllWords('undo the last commit', ['last', 'branch'])).toBe(false);
    expect(matchesAllWords('anything', [])).toBe(true);
  });
});
