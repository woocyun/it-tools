import { describeCharacter, describeText, SYMBOL_NAMES, symbolForName } from './characters';

describe('describeCharacter', () => {
  it('finds plain letters and their case', () => {
    expect(describeCharacter('a')).toEqual({ kind: 'letter', char: 'a', base: 'a', upper: false, accented: false });
    expect(describeCharacter('Z')).toEqual({ kind: 'letter', char: 'Z', base: 'z', upper: true, accented: false });
  });

  it('finds the base letter of accented letters', () => {
    expect(describeCharacter('\u00E9')).toEqual({
      kind: 'letter',
      char: '\u00E9',
      base: 'e',
      upper: false,
      accented: true,
    });
    expect(describeCharacter('\u00C5')).toMatchObject({ base: 'a', upper: true, accented: true });
    // A combining acute accent typed after the letter.
    expect(describeCharacter('e\u0301')).toMatchObject({ kind: 'letter', base: 'e', accented: true });
    expect(describeCharacter('\u0130')).toMatchObject({ kind: 'letter', base: 'i', upper: true });
  });

  it('does not take letters that do not decompose for Latin letters', () => {
    for (const char of ['\u00DF', '\u00E6', '\u00F8', '\u0142', '\uFB01', '\uFF21']) {
      expect(describeCharacter(char).kind).toBe('other');
    }
  });

  it('finds digits', () => {
    expect(describeCharacter('7')).toEqual({ kind: 'digit', char: '7', digit: 7 });
    // Arabic-Indic three is not one of 0 to 9.
    expect(describeCharacter('\u0663').kind).toBe('other');
  });

  it('names spaces, line breaks and punctuation', () => {
    expect(describeCharacter(' ')).toEqual({ kind: 'symbol', char: ' ', name: 'space' });
    expect(describeCharacter('\r\n')).toMatchObject({ name: 'new line' });
    expect(describeCharacter('?')).toMatchObject({ name: 'question mark' });
    expect(describeCharacter('\u2019')).toMatchObject({ name: 'apostrophe' });
    expect(describeCharacter('\u2014')).toMatchObject({ name: 'dash' });
  });

  it('gives other for emoji and other scripts', () => {
    expect(describeCharacter('\u{1F44D}\u{1F3FD}').kind).toBe('other');
    expect(describeCharacter('\u0416').kind).toBe('other');
    expect(describeCharacter('\u6F22').kind).toBe('other');
  });
});

describe('describeText', () => {
  it('describes each visible character', () => {
    expect(describeText('Hi 2!').map((info) => info.kind)).toEqual(['letter', 'letter', 'symbol', 'digit', 'symbol']);
    expect(describeText('\u{1F1EB}\u{1F1F7}e\u0301')).toHaveLength(2);
  });
});

describe('symbolForName', () => {
  it('reads every name back to a character with that name', () => {
    for (const name of Object.values(SYMBOL_NAMES)) {
      expect(SYMBOL_NAMES[symbolForName(name)!]).toBe(name);
    }
  });

  it('prefers the plain character and ignores case and spacing', () => {
    expect(symbolForName('Dash')).toBe('-');
    expect(symbolForName(' question   MARK ')).toBe('?');
    expect(symbolForName('new line')).toBe('\n');
    expect(symbolForName('apostrophe')).toBe("'");
    expect(symbolForName('hotel')).toBeUndefined();
  });
});
