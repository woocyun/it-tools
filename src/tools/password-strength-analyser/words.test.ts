import { findWordlike, findWords, readsLikeWord } from './patterns';
import { analysePassword, RATINGS, UNKNOWN_WORDS_MAX_RATING, type Analysis } from './strength';
import { everydayWords, wordBase } from './words';

function analyse(password: string): Analysis {
  const analysis = analysePassword(password);
  if (!analysis) throw new Error('No analysis');
  return analysis;
}

const ratingIndex = (password: string) => RATINGS.indexOf(analyse(password).rating);

describe('everydayWords', () => {
  it('holds the BIP39 words, the emoji words and the workplace words', () => {
    const words = everydayWords();
    expect(words.size).toBeGreaterThan(4000);
    for (const word of ['abandon', 'zebra', 'budget', 'coffee', 'rainbow', 'france', 'marketing', 'revenue']) {
      expect(words.has(word)).toBe(true);
    }
  });

  it('leaves out words too short to tell from random characters', () => {
    expect([...everydayWords()].every((word) => word.length >= 4)).toBe(true);
  });
});

describe('wordBase', () => {
  it('takes off common endings', () => {
    expect(wordBase('budget')).toEqual({ base: 'budget', ending: false });
    expect(wordBase('budgets')).toEqual({ base: 'budget', ending: true });
    expect(wordBase('marketed')).toEqual({ base: 'market', ending: true });
    expect(wordBase('planned')).toEqual({ base: 'plan', ending: true });
    expect(wordBase('xqzvtk')).toBeUndefined();
  });
});

describe('findWords', () => {
  it('finds words with capitals and look-alike symbols', () => {
    const tokens = (password: string) => findWords(Array.from(password)).map((match) => match.token);
    expect(tokens('MarketingBudget')).toEqual(expect.arrayContaining(['Marketing', 'Budget']));
    expect(tokens('m@rketingbudg3t')).toEqual(expect.arrayContaining(['m@rketing', 'budg3t']));
  });
});

describe('readsLikeWord', () => {
  it('tells words and names from random letters', () => {
    for (const word of ['quarterly', 'revenue', 'peterson', 'troubador']) expect(readsLikeWord(word)).toBe(true);
    for (const random of ['mxqvtjzrkwpf', 'fjqwmzxkpvbr', 'zzzab']) expect(readsLikeWord(random)).toBe(false);
  });

  it('finds unknown words in a password', () => {
    expect(findWordlike(Array.from('Tr0ub4dor&3')).some((match) => match.token === 'Tr0ub4dor')).toBe(true);
    expect(findWordlike(Array.from('k7#Qm2!xR9@vL4$wzJ8&pW3^nC6*tF1%'))).toEqual([]);
  });
});

describe('analysePassword with words', () => {
  it('estimates two everyday words as words, not as random letters', () => {
    expect(analyse('marketingbudget').rating).toBe('weak');
    expect(analyse('marketingbudget').matches.map((match) => match.kind)).toEqual(['word', 'word']);
  });

  it('is not fooled by simple capitals, digits, symbols or look-alike swaps', () => {
    for (const password of ['MarketingBudget', 'm@rketingbudg3t', 'marketing-budget', 'Marketingbudget2024!']) {
      expect(ratingIndex(password)).toBeLessThanOrEqual(RATINGS.indexOf('fair'));
    }
  });

  it('never calls letters that read like unknown words out of reach', () => {
    for (const password of ['thequickbrownfoxjumpsoverthelazydog', 'mysecretgardenpartyinthespringtimeagain']) {
      expect(ratingIndex(password)).toBeLessThanOrEqual(RATINGS.indexOf(UNKNOWN_WORDS_MAX_RATING));
    }
    expect(analyse('Tr0ub4dor&3').rating).not.toBe('very-strong');
  });

  it('says when part of the password reads like a word', () => {
    expect(analyse('quarterlyxyz7#Q').weaknesses.map((weakness) => weakness.revealed)).toContainEqual(
      expect.stringContaining('everyday word'),
    );
    expect(analyse('Tr0ub4dor&3').weaknesses.map((weakness) => weakness.revealed)).toContainEqual(
      expect.stringContaining("'Tr0ub4dor', which reads like a word or name"),
    );
  });

  it('still rates a long passphrase of random words well', () => {
    expect(analyse('cradle olympic tumble harvest nephew spirit').rating).toBe('very-strong');
    expect(ratingIndex('cradle olympic tumble harvest')).toBeGreaterThanOrEqual(RATINGS.indexOf('strong'));
  });

  it('still rates random characters well', () => {
    expect(analyse('k7#Qm2!xR9@vL4$wzJ8&pW3^nC6*tF1%').rating).toBe('very-strong');
    expect(analyse('mxqvtjzrkwpf').rating).toBe('strong');
  });
});
