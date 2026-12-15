import { parseStoredFavorites } from './stored';

describe('parseStoredFavorites', () => {
  it('returns the saved ids in order', () => {
    expect(parseStoredFavorites('["uuid-generator","ipv4-subnet-calculator"]')).toEqual([
      'uuid-generator',
      'ipv4-subnet-calculator',
    ]);
  });

  it('treats nothing saved as no favorites', () => {
    expect(parseStoredFavorites(null)).toEqual([]);
    expect(parseStoredFavorites('')).toEqual([]);
  });

  it('ignores data that is not a list of strings', () => {
    expect(parseStoredFavorites('not json')).toEqual([]);
    expect(parseStoredFavorites('{"a":1}')).toEqual([]);
    expect(parseStoredFavorites('["a",1,null,"b"]')).toEqual(['a', 'b']);
  });

  it('drops duplicates', () => {
    expect(parseStoredFavorites('["a","b","a"]')).toEqual(['a', 'b']);
  });
});
