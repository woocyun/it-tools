import {
  capitalisationGuesses,
  characterClass,
  commonPasswordCount,
  commonPasswordRank,
  findCommonPasswords,
  findDates,
  findKeyboardRuns,
  findRepeats,
  findSequences,
} from './patterns';

const chars = (text: string) => Array.from(text);
const tokens = (matches: { token: string }[]) => matches.map((match) => match.token);

describe('the common-password list', () => {
  it('holds a few thousand entries, most common first', () => {
    expect(commonPasswordCount()).toBe(3000);
    expect(commonPasswordRank('123456')).toBe(1);
    expect(commonPasswordRank('password')).toBe(2);
    expect(commonPasswordRank('PassWord')).toBe(2);
    expect(commonPasswordRank('not-a-common-one-x7')).toBeUndefined();
  });
});

describe('findCommonPasswords', () => {
  it('finds a whole common password, in any case', () => {
    expect(findCommonPasswords(chars('Password'))).toContainEqual(
      expect.objectContaining({ kind: 'common', word: 'password', rank: 2, start: 0, end: 8, leet: false, guesses: 4 }),
    );
  });

  it('finds common passwords inside a longer one', () => {
    const found = findCommonPasswords(chars('xxdragonyy'));
    expect(found).toContainEqual(expect.objectContaining({ word: 'dragon', start: 2, end: 8 }));
  });

  it('undoes look-alike symbols', () => {
    const found = findCommonPasswords(chars('p@ssw0rd'));
    expect(found).toContainEqual(expect.objectContaining({ word: 'password', leet: true, start: 0, end: 8 }));
    expect(findCommonPasswords(chars('$unsh1ne'))).toContainEqual(expect.objectContaining({ word: 'sunshine', leet: true }));
  });

  it('reads it backwards', () => {
    expect(findCommonPasswords(chars('drowssap'))).toContainEqual(
      expect.objectContaining({ word: 'password', reversed: true }),
    );
  });

  it('charges more for capitals in odd places than at the start', () => {
    const [plain] = findCommonPasswords(chars('monkey'));
    const [first] = findCommonPasswords(chars('Monkey'));
    const [odd] = findCommonPasswords(chars('mOnKeY'));
    expect(first.guesses).toBe(plain.guesses * 2);
    expect(odd.guesses).toBeGreaterThan(first.guesses);
  });

  it('ignores short entries that turn up inside a longer password', () => {
    expect(findCommonPasswords(chars('xq7zabc'))).toEqual([]);
  });
});

describe('capitalisationGuesses', () => {
  it('counts the common capitalisations as cheap', () => {
    expect(capitalisationGuesses('hello')).toBe(1);
    expect(capitalisationGuesses('Hello')).toBe(2);
    expect(capitalisationGuesses('hellO')).toBe(2);
    expect(capitalisationGuesses('HELLO')).toBe(2);
    expect(capitalisationGuesses('hEllo')).toBe(5);
    expect(capitalisationGuesses('1234')).toBe(1);
  });
});

describe('findRepeats', () => {
  const unitGuesses = () => 100;

  it('finds runs of one character, three or more long', () => {
    expect(findRepeats(chars('xaaaay'), unitGuesses)).toEqual([
      expect.objectContaining({ kind: 'repeat', token: 'aaaa', unit: 'a', count: 4, start: 1, end: 5 }),
    ]);
    expect(findRepeats(chars('xaay'), unitGuesses)).toEqual([]);
  });

  it('finds a group repeated back to back, costed from the group', () => {
    expect(findRepeats(chars('abcabcabc'), unitGuesses)).toContainEqual(
      expect.objectContaining({ token: 'abcabcabc', unit: 'abc', count: 3, guesses: 300 }),
    );
  });

  it('reports only the longest run from each start', () => {
    expect(tokens(findRepeats(chars('ababab'), unitGuesses))).toEqual(['ababab', 'baba']);
  });
});

describe('findSequences', () => {
  it('finds letters and digits in order, either way', () => {
    expect(findSequences(chars('abcd'))).toEqual([
      expect.objectContaining({ kind: 'sequence', token: 'abcd', order: 'alphabetical', descending: false }),
    ]);
    expect(findSequences(chars('x4321y'))).toEqual([
      expect.objectContaining({ token: '4321', order: 'numeric', descending: true, start: 1, end: 5 }),
    ]);
    expect(tokens(findSequences(chars('XYZ')))).toEqual(['XYZ']);
  });

  it('needs three in a row of one kind', () => {
    expect(findSequences(chars('ab'))).toEqual([]);
    expect(findSequences(chars('acegi'))).toEqual([]);
    expect(findSequences(chars('aBc'))).toEqual([]);
  });

  it('finds separate runs', () => {
    expect(tokens(findSequences(chars('abc-789')))).toEqual(['abc', '789']);
  });
});

describe('findKeyboardRuns', () => {
  it('finds neighbouring keys along a row, either way', () => {
    expect(tokens(findKeyboardRuns(chars('qwerty')))).toEqual(['qwerty']);
    expect(tokens(findKeyboardRuns(chars('1lkjhg')))).toEqual(['lkjhg']);
    expect(tokens(findKeyboardRuns(chars('zxcv!')))).toEqual(['zxcv']);
  });

  it('follows the shifted row too', () => {
    expect(tokens(findKeyboardRuns(chars('!@#$%')))).toEqual(['!@#$%']);
    expect(tokens(findKeyboardRuns(chars('QWERasdf')))).toEqual(['QWER', 'asdf']);
  });

  it('needs four keys in a row', () => {
    expect(findKeyboardRuns(chars('qwe'))).toEqual([]);
    expect(findKeyboardRuns(chars('qaz2'))).toEqual([]);
  });
});

describe('findDates', () => {
  it('finds years from 1900 to 2039', () => {
    expect(findDates(chars('x1990'))).toContainEqual(expect.objectContaining({ kind: 'year', token: '1990', start: 1 }));
    expect(findDates(chars('2039'))).toEqual([expect.objectContaining({ kind: 'year' })]);
    expect(findDates(chars('1899'))).toEqual([]);
    expect(findDates(chars('2040'))).toEqual([]);
  });

  it('finds dates in day-month-year, month-day-year and year-month-day order', () => {
    for (const date of ['31121990', '12311990', '19901231', '311290', '123190', '901231']) {
      expect(findDates(chars(date))).toContainEqual(expect.objectContaining({ kind: 'date', token: date }));
    }
  });

  it('finds dates with separators', () => {
    for (const date of ['31/12/1990', '12-31-90', '1990.12.31', '1/2/03']) {
      expect(findDates(chars(date))).toContainEqual(expect.objectContaining({ kind: 'date', token: date }));
    }
    expect(findDates(chars('31/12-1990')).filter((match) => match.kind === 'date')).toEqual([]);
  });

  it('rejects impossible dates', () => {
    expect(findDates(chars('32131990')).filter((match) => match.kind === 'date')).toEqual([]);
    expect(findDates(chars('99/99/99'))).toEqual([]);
  });
});

describe('characterClass', () => {
  it('sorts characters into classes', () => {
    expect(['a', 'Z', '5', '#', ' ', '\u00e9', '\u{1F511}'].map(characterClass)).toEqual([
      'lowercase',
      'uppercase',
      'digits',
      'symbols',
      'symbols',
      'other',
      'other',
    ]);
  });
});
