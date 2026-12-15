import {
  analysePassword,
  ATTACK_SPEEDS,
  formatBits,
  formatCrackTime,
  formatGuesses,
  groupDigits,
  MAX_ANALYSED_LENGTH,
  rate,
  RATINGS,
  type Analysis,
} from './strength';

// Made-up passwords with no pattern in them, for comparisons. Never use one for anything real.
const RANDOM = 'k7#Qm2!xR9@vL4$wzJ8&pW3^nC6*tF1%';

function analyse(password: string): Analysis {
  const analysis = analysePassword(password);
  if (!analysis) throw new Error('No analysis');
  return analysis;
}

const kinds = (password: string) => analyse(password).matches.map((match) => match.kind);
const revealed = (password: string) => analyse(password).weaknesses.map((weakness) => weakness.revealed);
const ratingIndex = (password: string) => RATINGS.indexOf(analyse(password).rating);

describe('analysePassword', () => {
  it('has nothing to say about an empty password', () => {
    expect(analysePassword('')).toBeNull();
  });

  it('counts characters, not UTF-16 units, and lists the classes used', () => {
    const analysis = analyse('aB3$\u00e9\u{1F511}');
    expect(analysis.length).toBe(6);
    expect([...analysis.classes].sort()).toEqual(['digits', 'lowercase', 'other', 'symbols', 'uppercase']);
  });

  it('rates a common password below a random one of the same length', () => {
    for (const common of ['123456', 'password', 'qwerty', 'iloveyou', 'sunshine', 'football', 'letmein', 'p@ssw0rd']) {
      const random = RANDOM.slice(0, common.length);
      expect(analyse(common).log10Guesses).toBeLessThan(analyse(random).log10Guesses);
      expect(ratingIndex(common)).toBeLessThan(ratingIndex(random));
      expect(analyse(common).rating).toBe('very-weak');
    }
  });

  it('rates a long random password strong', () => {
    expect(analyse(RANDOM.slice(0, 12)).rating).toBe('very-strong');
    expect(analyse(RANDOM).rating).toBe('very-strong');
    expect(analyse('mxqvtjzrkwpf').rating).toBe('strong');
    expect(analyse(RANDOM).weaknesses).toEqual([]);
  });

  it('never estimates more than trying every string of its characters and length', () => {
    // 8 characters from lowercase, capitals, digits and symbols: 95^8.
    expect(analyse(RANDOM.slice(0, 8)).log10Guesses).toBeCloseTo(8 * Math.log10(95));
    expect(analyse(RANDOM.slice(0, 8)).entropyBits).toBeCloseTo(8 * Math.log2(95));
  });

  it('sees each pattern and lowers the estimate for it', () => {
    const cases: [string, string][] = [
      ['aaaaaaaaaaaa', 'repeat'],
      ['xk9!xk9!xk9!', 'repeat'],
      ['abcdefghijkl', 'sequence'],
      ['987654321098', 'sequence'],
      ['qwertyuiop[]', 'keyboard'],
      ['31/12/1990', 'date'],
      ['Tower1987', 'year'],
      ['P@55w0rd', 'common'],
    ];
    for (const [password, kind] of cases) {
      expect(kinds(password)).toContain(kind);
      const random = RANDOM.slice(0, password.length);
      expect(analyse(password).log10Guesses).toBeLessThan(analyse(random).log10Guesses);
    }
  });

  it('builds the estimate from the cheapest way to make the password', () => {
    expect(kinds('dragon1990')).toEqual(['common', 'year']);
    expect(kinds('monkeyfghij')).toEqual(['common', 'sequence']);
    // `password` alone is cheaper than any pattern inside it.
    expect(kinds('password')).toEqual(['common']);
  });

  it('explains the weaknesses in short sentences', () => {
    expect(revealed('password')).toEqual([
      "Is 'password', number 2 of the 3,000 most common passwords.",
      'Is only 8 characters long.',
      'Uses only lowercase letters.',
    ]);
    expect(revealed('p@ssw0rd')).toContain("Contains the common password 'password', with look-alike symbols swapped in.");
    expect(revealed('drowssap')).toContain("Contains the common password 'password', spelled backwards.");
    expect(revealed('aaaa')).toContain("Repeats 'a' 4 times.");
    expect(revealed('7qa!7qa!')).toContain("Repeats '7qa!' 2 times.");
    expect(revealed('k7#Qtsrqp')).toContain("Contains the sequence 'tsrqp', in reverse alphabetical order.");
    expect(revealed('k7#Q4567')).toContain("Contains the sequence '4567', in numeric order.");
    expect(revealed('a7zasdfg')).toContain("Contains 'asdfg', neighbouring keys on a keyboard row.");
    expect(revealed('k7#Q1990')).toContain("Contains the year '1990'.");
    expect(revealed('k7#Q12/31/1990')).toContain("Contains the date '12/31/1990'.");
    expect(revealed('12345678901234')).toContain('Uses only digits.');
  });

  it('says the same without quoting the password, for when it is hidden', () => {
    expect(analyse('password').weaknesses[0].hidden).toBe('Is number 2 of the 3,000 most common passwords.');
    for (const password of ['p@ssw0rd', 'aaaa', '7qa!7qa!', 'k7#Qtsrqp', 'a7zasdfg', 'k7#Q1990', 'k7#Q12/31/1990']) {
      for (const { hidden } of analyse(password).weaknesses) {
        expect(hidden).not.toContain("'");
      }
    }
  });

  it('analyses only the start of a very long password, which can only lower the estimate', () => {
    const analysis = analyse('x'.repeat(300));
    expect(analysis.length).toBe(300);
    expect(analysis.truncated).toBe(true);
    expect(analysis.rating).toBe('very-weak');
    expect(analysis.weaknesses.map((weakness) => weakness.revealed)).toContain(
      `Only the first ${MAX_ANALYSED_LENGTH} characters were analysed.`,
    );
  });

  it('stays quick on long passwords', () => {
    const started = Date.now();
    analysePassword('aB3$'.repeat(25));
    analysePassword(RANDOM.repeat(4));
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe('rate', () => {
  it('rates by the power of ten of the guesses', () => {
    expect([0, 5.9, 6, 9.9, 10, 13.9, 14, 17.9, 18, 40].map(rate)).toEqual([
      'very-weak',
      'very-weak',
      'weak',
      'weak',
      'fair',
      'fair',
      'strong',
      'strong',
      'very-strong',
      'very-strong',
    ]);
  });
});

describe('formatting', () => {
  it('writes small counts in full and large ones as powers of ten', () => {
    expect(formatGuesses(Math.log10(2))).toBe('2');
    expect(formatGuesses(Math.log10(51240))).toBe('51,240');
    expect(formatGuesses(Math.log10(3.4e14))).toBe('3.4 \u00d7 10\u00b9\u2074');
    expect(formatGuesses(Math.log10(9.99e7))).toBe('1.0 \u00d7 10\u2078');
  });

  it('groups digits in threes', () => {
    expect([0, 999, 1000, 1234567].map(groupDigits)).toEqual(['0', '999', '1,000', '1,234,567']);
  });

  it('rounds bits to whole numbers', () => {
    expect(formatBits(52.56)).toBe('53 bits');
    expect(formatBits(1)).toBe('1 bit');
  });

  it('writes crack times in plain words', () => {
    const time = (guesses: number, perSecond: number) => formatCrackTime(Math.log10(guesses), perSecond);
    expect(time(5, 10)).toBe('Less than a second');
    expect(time(10, 10)).toBe('1 second');
    expect(time(1200, 10)).toBe('2 minutes');
    expect(time(36000 * 3, 10)).toBe('3 hours');
    expect(time(86400 * 10 * 50, 10)).toBe('2 months');
    expect(time(3.16e9, 10)).toBe('10 years');
    expect(time(3.16e13, 10)).toBe('Thousands of years');
    expect(time(3.16e16, 10)).toBe('Millions of years');
    expect(time(1e30, 10)).toBe('Billions of years or more');
    expect(formatCrackTime(400, 10)).toBe('Billions of years or more');
  });

  it('labels each attack speed', () => {
    expect(ATTACK_SPEEDS.map((speed) => speed.perSecond)).toEqual([10, 1e4, 1e10]);
  });
});
