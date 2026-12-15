import { DIGIT_WORDS, joinSpelled, LETTER_WORDS, readNato, spellText, type SpellOptions } from './nato';

const PLAIN: SpellOptions = { showCase: false, niner: false, radioDigits: false };

function spell(text: string, options: Partial<SpellOptions> = {}, separator: 'line' | 'space' | 'dash' = 'space') {
  return joinSpelled(spellText(text, { ...PLAIN, ...options }), separator);
}

const ALPHABET =
  'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo ' +
  'Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu';

describe('spellText', () => {
  it('spells every letter with the ICAO words', () => {
    expect(spell('abcdefghijklmnopqrstuvwxyz')).toBe(ALPHABET);
    expect(spell('ABCDEFGHIJKLMNOPQRSTUVWXYZ')).toBe(ALPHABET);
    expect(Object.keys(LETTER_WORDS)).toHaveLength(26);
  });

  it('spells every digit', () => {
    expect(spell('0123456789')).toBe('Zero One Two Three Four Five Six Seven Eight Nine');
    expect(DIGIT_WORDS).toHaveLength(10);
  });

  it('uses Niner and Tree, Fower, Fife as options', () => {
    expect(spell('3459', { niner: true })).toBe('Three Four Five Niner');
    expect(spell('3459', { radioDigits: true })).toBe('Tree Fower Fife Nine');
    expect(spell('3459', { niner: true, radioDigits: true })).toBe('Tree Fower Fife Niner');
  });

  it('spells the example', () => {
    expect(spell('Hi 2')).toBe('Hotel India (space) Two');
  });

  it('shows case as an option', () => {
    expect(spell('Hi 2', { showCase: true })).toBe('Uppercase Hotel Lowercase India (space) Two');
  });

  it('names punctuation and line breaks', () => {
    expect(spell('a.b,c-d_e!f?')).toBe(
      'Alfa (period) Bravo (comma) Charlie (dash) Delta (underscore) Echo (exclamation mark) Foxtrot (question mark)',
    );
    expect(spell('@#/\t\n')).toBe('(at sign) (hash) (slash) (tab) (new line)');
    expect(spell('a\r\nb')).toBe('Alfa (new line) Bravo');
  });

  it('spells accented letters by their base letter, with the letter as typed', () => {
    expect(spell('Caf\u00E9')).toBe('Charlie Alfa Foxtrot Echo (\u00E9)');
    expect(spell('\u00C5', { showCase: true })).toBe('Uppercase Alfa (\u00C5)');
    expect(spell('n\u0303')).toBe('November (n\u0303)');
    const [item] = spellText('\u00FC', PLAIN);
    expect(item).toMatchObject({ kind: 'letter', accented: true });
  });

  it('passes emoji, other scripts and other letters through, marked', () => {
    expect(spell('\u{1F44D}\u{1F3FD}')).toBe('[\u{1F44D}\u{1F3FD}]');
    expect(spell('\u{1F468}\u200D\u{1F469}\u200D\u{1F467}')).toBe('[\u{1F468}\u200D\u{1F469}\u200D\u{1F467}]');
    expect(spell('\u0416\u6F22\u00DF')).toBe('[\u0416] [\u6F22] [\u00DF]');
    expect(spellText('\u0416', PLAIN)[0].kind).toBe('other');
  });

  it('writes invisible characters as code points', () => {
    expect(spell('a\u200Bb')).toBe('Alfa [U+200B] Bravo');
    expect(spell('\u0000')).toBe('[U+0000]');
  });

  it('gives nothing for empty text', () => {
    expect(spellText('', PLAIN)).toEqual([]);
  });
});

describe('joinSpelled', () => {
  it('puts one character per line, or separates with spaces or dashes', () => {
    expect(spell('Ab 1', { showCase: true }, 'line')).toBe('Uppercase Alfa\nLowercase Bravo\n(space)\nOne');
    expect(spell('ax', {}, 'dash')).toBe('Alfa - X-ray');
  });
});

describe('readNato', () => {
  it('reads every letter word back as capitals', () => {
    expect(readNato(ALPHABET)).toEqual({ text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', unknown: [] });
  });

  it('reads every digit word back, including the radio pronunciations', () => {
    expect(readNato('Zero One Two Three Four Five Six Seven Eight Nine').text).toBe('0123456789');
    expect(readNato('Tree Fower Fife Niner').text).toBe('3459');
  });

  it('accepts the common variants and ignores case', () => {
    expect(readNato('alpha JULIET xray Whisky').text).toBe('AJXW');
    expect(readNato('X ray X-ray x-RAY').text).toBe('XXX');
  });

  it('reads case words', () => {
    expect(readNato('Uppercase Hotel Lowercase India (space) Two').text).toBe('Hi 2');
    expect(readNato('lowercase alfa capital bravo small charlie').text).toBe('aBc');
  });

  it('reads symbol names with or without parentheses', () => {
    expect(readNato('Alfa (period) Bravo stop Charlie (question mark) (new line) dash space').text).toBe(
      'A.B.C?\n- ',
    );
  });

  it('splits words joined by dashes and commas', () => {
    expect(readNato('Hotel-India, X-ray-Ray').unknown).toEqual(['ray']);
    expect(readNato('Hotel-India,Kilo').text).toBe('HIK');
  });

  it('reads characters in brackets and code points', () => {
    expect(readNato('[\u0416] [U+200B] [U+1F44D]').text).toBe('\u0416\u200B\u{1F44D}');
  });

  it('reads accented letters after their base letter', () => {
    expect(readNato('Charlie Alfa Foxtrot Echo (\u00E9)').text).toBe('CAF\u00E9');
    expect(readNato('Echo (\u00F1)').unknown).toEqual(['(\u00F1)']);
  });

  it('lists words it does not know and leaves them out', () => {
    expect(readNato('Hotel banana India')).toEqual({ text: 'HI', unknown: ['banana'] });
  });

  it('reads back what spellText writes', () => {
    const samples = ['Hi 2', 'P@ssw0rd!', 'Caf\u00E9 \u00C5 n\u0303', 'a\u200Bb \u{1F44D}', 'line one\nline two', '3459'];
    for (const text of samples) {
      for (const separator of ['line', 'space', 'dash'] as const) {
        const spelled = spell(text, { showCase: true, niner: true, radioDigits: true }, separator);
        expect(readNato(spelled)).toEqual({ text, unknown: [] });
      }
    }
  });
});
