import { numeronym, numeronymText, WELL_KNOWN, type NumeronymOptions } from './numeronym';

const PARTS: NumeronymOptions = { minLength: 4, split: 'parts' };
const WHOLE: NumeronymOptions = { minLength: 4, split: 'whole' };

describe('numeronym', () => {
  it('keeps the first and last letter and counts the ones between', () => {
    expect(numeronym('internationalization')).toBe('i18n');
    expect(numeronym('localization')).toBe('l10n');
    expect(numeronym('Kubernetes')).toBe('K8s');
    expect(numeronym('accessibility')).toBe('a11y');
  });

  it('keeps the case of the first and last letter', () => {
    expect(numeronym('INTERNATIONALIZATION')).toBe('I18N');
    expect(numeronym('LocalizatioN')).toBe('L10N');
  });

  it('keeps words shorter than the minimum length', () => {
    expect(numeronym('a')).toBe('a');
    expect(numeronym('an')).toBe('an');
    expect(numeronym('the')).toBe('the');
    expect(numeronym('code')).toBe('c2e');
    expect(numeronym('code', 5)).toBe('code');
    expect(numeronym('codes', 5)).toBe('c3s');
  });

  it('always keeps words of three characters', () => {
    expect(numeronym('the', 1)).toBe('the');
  });

  it('keeps words without letters', () => {
    expect(numeronym('2026')).toBe('2026');
  });

  it('counts an emoji or a letter with combining marks as one character', () => {
    const family = String.fromCodePoint(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467);
    expect(numeronym(`ab${family}cd`)).toBe('a3d');
    expect(numeronym(`${family}abc`)).toBe(`${family}2c`);
    const accentedE = 'e\u0301';
    expect(numeronym(`caf${accentedE}s`)).toBe('c3s');
    expect(numeronym(`${accentedE}cole`)).toBe(`${accentedE}3e`);
    expect(numeronym(`na${'i\u0308'}ve`)).toBe('n3e');
  });

  it('gives every well-known numeronym from its word', () => {
    for (const { numeronym: expected, word } of WELL_KNOWN) {
      expect(numeronym(word)).toBe(expected);
    }
  });
});

describe('numeronymText', () => {
  it('converts each word and keeps spaces and punctuation', () => {
    expect(numeronymText('internationalization and localization.', PARTS)).toEqual({
      text: 'i18n and l10n.',
      changed: 2,
      short: 1,
    });
    expect(numeronymText('  Hello, world!\nRun Kubernetes (today)', PARTS).text).toBe('  H3o, w3d!\nRun K8s (t3y)');
  });

  it('returns empty text unchanged', () => {
    expect(numeronymText('', PARTS)).toEqual({ text: '', changed: 0, short: 0 });
  });

  it('keeps an apostrophe inside its word', () => {
    expect(numeronymText("don't shouldn't", PARTS).text).toBe('d3t s7t');
    expect(numeronymText("'quoted'", PARTS).text).toBe("'q4d'");
  });

  it('treats each part of a hyphenated word separately', () => {
    expect(numeronymText('state-of-the-art', PARTS).text).toBe('s3e-of-the-art');
    expect(numeronymText('state-of-the-art', WHOLE).text).toBe('s14t');
  });

  it('treats each part of a camelCase word separately', () => {
    expect(numeronymText('KubernetesCluster', PARTS).text).toBe('K8sC5r');
    expect(numeronymText('KubernetesCluster', WHOLE).text).toBe('K15r');
    expect(numeronymText('XMLHttpRequest', PARTS).text).toBe('XMLH2pR5t');
    expect(numeronymText('XMLHttpRequest', WHOLE).text).toBe('X12t');
    expect(numeronymText('getUserName', PARTS).text).toBe('getU2rN2e');
  });

  it('does not join hyphens at the edge of a word', () => {
    expect(numeronymText('-flag --verbose x-', WHOLE).text).toBe('-f2g --v5e x-');
  });

  it('applies the minimum length', () => {
    expect(numeronymText('code review', { minLength: 6, split: 'parts' })).toEqual({
      text: 'code r4w',
      changed: 1,
      short: 1,
    });
  });
});
