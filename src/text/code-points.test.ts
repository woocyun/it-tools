import { GENERAL_CATEGORIES, generalCategory, SCRIPTS, scriptName, utf16Units } from './code-points';

describe('generalCategory', () => {
  it('finds the category of letters, marks, numbers, symbols and others', () => {
    expect(generalCategory(0x41)).toBe('Lu');
    expect(generalCategory(0x61)).toBe('Ll');
    expect(generalCategory(0x1c5)).toBe('Lt');
    expect(generalCategory(0x4e2d)).toBe('Lo');
    expect(generalCategory(0x301)).toBe('Mn');
    expect(generalCategory(0x35)).toBe('Nd');
    expect(generalCategory(0x2d)).toBe('Pd');
    expect(generalCategory(0x20ac)).toBe('Sc');
    expect(generalCategory(0x1f600)).toBe('So');
    expect(generalCategory(0x1f3fd)).toBe('Sk');
    expect(generalCategory(0x20)).toBe('Zs');
    expect(generalCategory(0x0a)).toBe('Cc');
    expect(generalCategory(0x200d)).toBe('Cf');
    expect(generalCategory(0xd83d)).toBe('Cs');
    expect(generalCategory(0xe000)).toBe('Co');
    expect(generalCategory(0x378)).toBe('Cn');
  });

  it('names every category', () => {
    expect(Object.keys(GENERAL_CATEGORIES)).toHaveLength(30);
    expect(GENERAL_CATEGORIES.Lu).toBe('Uppercase letter');
  });
});

describe('scriptName', () => {
  it('knows every script in the list', () => {
    for (const script of SCRIPTS) expect(() => new RegExp(`\\p{Script=${script}}`, 'u')).not.toThrow();
  });

  it('names the script of a code point', () => {
    expect(scriptName(0x41)).toBe('Latin');
    expect(scriptName(0x3b1)).toBe('Greek');
    expect(scriptName(0x416)).toBe('Cyrillic');
    expect(scriptName(0x4e2d)).toBe('Han');
    expect(scriptName(0x301)).toBe('Inherited');
    expect(scriptName(0x1f600)).toBe('Common');
    expect(scriptName(0x10300)).toBe('Old Italic');
    expect(scriptName(0x7ca)).toBe("N'Ko");
    expect(scriptName(0xd800)).toBeUndefined();
    expect(scriptName(0x378)).toBeUndefined();
  });
});

describe('utf16Units', () => {
  it('writes code units in hex', () => {
    expect(utf16Units(0x41)).toBe('0041');
    expect(utf16Units(0x1f600)).toBe('D83D DE00');
    expect(utf16Units(0x10ffff)).toBe('DBFF DFFF');
  });
});
