import {
  applyPreset,
  defaultOptions,
  maskCharacter,
  matchingPreset,
  obfuscate,
  type ObfuscateOptions,
} from './obfuscate';

function run(text: string, options: Partial<ObfuscateOptions> = {}) {
  return obfuscate(text, { ...defaultOptions, ...options });
}

function hide(text: string, options: Partial<ObfuscateOptions> = {}): string {
  return run(text, options).text;
}

const KEY = 'sk_test_EXAMPLE0000000000abcd';
const CARD = '4242 4242 4242 4242';

describe('obfuscate', () => {
  it('keeps the first and last four characters by default', () => {
    expect(hide(KEY)).toBe('sk_t' + '*'.repeat(KEY.length - 8) + 'abcd');
    const result = run(KEY);
    expect(result.shown).toBe(8);
    expect(result.hidden).toBe(KEY.length - 8);
    expect(result.tooShort).toBe(0);
  });

  it('keeps any number at the start and end, including none', () => {
    expect(hide('abcdefghij', { keepStart: 2, keepEnd: 3 })).toBe('ab*****hij');
    expect(hide('abcdefghij', { keepStart: 0, keepEnd: 3 })).toBe('*******hij');
    expect(hide('abcdefghij', { keepStart: 2, keepEnd: 0 })).toBe('ab********');
    expect(hide('abcdefghij', { keepStart: 0, keepEnd: 0 })).toBe('**********');
  });

  it('uses the mask character chosen, or its first character, or * when empty', () => {
    expect(hide('abcdefghij', { mask: '\u2022' })).toBe('abcd\u2022\u2022ghij');
    expect(hide('abcdefghij', { mask: 'x' })).toBe('abcdxxghij');
    expect(hide('abcdefghij', { mask: '#?' })).toBe('abcd##ghij');
    expect(hide('abcdefghij', { mask: '' })).toBe('abcd**ghij');
    expect(maskCharacter('')).toBe('*');
  });

  it('takes a whole emoji as the custom mask character', () => {
    const family = String.fromCodePoint(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467);
    expect(maskCharacter(family + 'x')).toBe(family);
    expect(hide('abcdefghij', { mask: family })).toBe('abcd' + family + family + 'ghij');
  });

  it('counts graphemes, so emoji and accented letters are never split', () => {
    const thumbs = String.fromCodePoint(0x1f44d, 0x1f3fd);
    const flag = String.fromCodePoint(0x1f1eb, 0x1f1f7);
    const accented = 'e\u0301';
    const text = thumbs + 'abc' + accented + 'def' + flag;
    expect(hide(text, { keepStart: 1, keepEnd: 1 })).toBe(thumbs + '*******' + flag);
    expect(hide(text, { keepStart: 4, keepEnd: 0 })).toBe(thumbs + 'abc' + '*****');
    expect(hide(text, { keepStart: 5, keepEnd: 0 })).toBe(thumbs + 'abc' + accented + '****');
  });

  describe('when the text is too short', () => {
    it('hides all of it and says so', () => {
      const result = run('abcdefgh');
      expect(result.text).toBe('********');
      expect(result.tooShort).toBe(1);
      expect(result.shown).toBe(0);
      expect(result.hidden).toBe(8);
      expect(hide('abc')).toBe('***');
    });

    it('hides as asked once one character is left to hide', () => {
      expect(run('abcdefghi').text).toBe('abcd*fghi');
      expect(run('abcdefghi').tooShort).toBe(0);
    });

    it('leaves empty text empty', () => {
      expect(run('')).toEqual({ text: '', hidden: 0, shown: 0, tooShort: 0 });
    });
  });

  describe('spaces and separators', () => {
    it('masks them by default', () => {
      expect(hide('ab-cd ef.gh')).toBe('ab-c***f.gh');
    });

    it('keeps them and leaves them out of the count when asked', () => {
      expect(hide(CARD, { keepStart: 0, keepEnd: 4, keepSeparators: true })).toBe('**** **** **** 4242');
      expect(hide('a-b.c@d:e/f g', { keepStart: 1, keepEnd: 1, keepSeparators: true })).toBe('a-*.*@*:*/* g');
      const result = run(CARD, { keepStart: 0, keepEnd: 4, keepSeparators: true });
      expect(result.hidden).toBe(12);
      expect(result.shown).toBe(4);
    });

    it('leaves text of separators only as it is', () => {
      expect(run(' - ', { keepSeparators: true })).toEqual({ text: ' - ', hidden: 0, shown: 0, tooShort: 0 });
    });
  });

  describe('fixed length', () => {
    it('writes the same number of mask characters whatever the length hidden', () => {
      expect(hide(KEY, { length: 'fixed', fixedCount: 6 })).toBe('sk_t******abcd');
      expect(hide('abcdefghi', { length: 'fixed', fixedCount: 6 })).toBe('abcd******fghi');
      expect(hide('abc', { length: 'fixed', fixedCount: 6 })).toBe('******');
    });

    it('drops separators inside the hidden part but keeps those around it', () => {
      expect(hide(CARD, { keepStart: 0, keepEnd: 4, keepSeparators: true, length: 'fixed', fixedCount: 4 })).toBe(
        '**** 4242',
      );
      expect(hide(' abcdef ', { keepStart: 1, keepEnd: 1, keepSeparators: true, length: 'fixed', fixedCount: 3 })).toBe(
        ' a***f ',
      );
    });

    it('writes at least one mask character', () => {
      expect(hide('abcdefghij', { length: 'fixed', fixedCount: 0 })).toBe('abcd*ghij');
    });
  });

  describe('email domain', () => {
    it('keeps everything from the last @ and hides the name', () => {
      expect(hide('jane.doe@example.com', { keepStart: 1, keepEnd: 0, keepEmailDomain: true })).toBe(
        'j*******@example.com',
      );
      expect(hide('"a@b"@example.com', { keepStart: 1, keepEnd: 0, keepEmailDomain: true })).toBe('"****@example.com');
    });

    it('hides all of a name that is too short', () => {
      const result = run('j@example.com', { keepStart: 1, keepEnd: 0, keepEmailDomain: true });
      expect(result.text).toBe('*@example.com');
      expect(result.tooShort).toBe(1);
    });

    it('works on text without an @ as usual', () => {
      expect(hide('abcdefghij', { keepEmailDomain: true })).toBe('abcd**ghij');
    });
  });

  describe('lines', () => {
    const lines = 'sk_test_EXAMPLE1111\r\nabc\n\nsk_test_EXAMPLE2222\rend';

    it('obfuscates each line on its own and keeps the line breaks', () => {
      const result = run(lines);
      expect(result.text).toBe('sk_t***********1111\r\n***\n\nsk_t***********2222\r***');
      expect(result.tooShort).toBe(2);
    });

    it('treats the whole text as one when asked', () => {
      const text = 'abcd\nefgh\nijkl';
      expect(hide(text, { eachLine: false })).toBe('abcd******ijkl');
      expect(hide(text, { eachLine: false, keepSeparators: true })).toBe('abcd\n****\nijkl');
      expect(run('abc\ndef', { eachLine: false }).tooShort).toBe(1);
    });
  });
});

describe('presets', () => {
  it('API key keeps the first and last four', () => {
    const options = applyPreset({ ...defaultOptions, keepStart: 0, keepSeparators: true }, 'api-key');
    expect(obfuscate(KEY, options).text).toBe('sk_t' + '*'.repeat(KEY.length - 8) + 'abcd');
  });

  it('card number keeps the last four and the spaces', () => {
    expect(obfuscate(CARD, applyPreset(defaultOptions, 'card')).text).toBe('**** **** **** 4242');
  });

  it('email keeps the first letter of the name and the domain', () => {
    expect(obfuscate('someone@example.com', applyPreset(defaultOptions, 'email')).text).toBe('s******@example.com');
  });

  it('phone keeps the last two digits and the shape', () => {
    expect(obfuscate('+1 555-0100-0199', applyPreset(defaultOptions, 'phone')).text).toBe('** ***-****-**99');
    const lastFour = { ...applyPreset(defaultOptions, 'phone'), keepEnd: 4 };
    expect(obfuscate('555 0199', lastFour).text).toBe('*** 0199');
  });

  it('keep the mask character and line handling', () => {
    const options = applyPreset({ ...defaultOptions, mask: 'x', eachLine: false }, 'card');
    expect(options.mask).toBe('x');
    expect(options.eachLine).toBe(false);
  });

  it('are recognised from the options they set', () => {
    expect(matchingPreset(defaultOptions)).toBe('api-key');
    expect(matchingPreset(applyPreset(defaultOptions, 'email'))).toBe('email');
    expect(matchingPreset({ ...applyPreset(defaultOptions, 'card'), fixedCount: 3 })).toBe('card');
    expect(matchingPreset({ ...applyPreset(defaultOptions, 'card'), length: 'fixed' })).toBeUndefined();
    expect(matchingPreset({ ...defaultOptions, keepStart: 3 })).toBeUndefined();
  });
});
