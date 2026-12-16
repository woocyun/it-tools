import { stacksValue } from './value-row';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

describe('stacksValue', () => {
  it('keeps a short value beside its label', () => {
    expect(stacksValue('inline', '192.168.0.1', false)).toBe(false);
    expect(stacksValue('inline', 'x'.repeat(24), false)).toBe(false);
  });

  it('puts a long or multiline value under its label', () => {
    expect(stacksValue('inline', 'x'.repeat(25), false)).toBe(true);
    expect(stacksValue('inline', 'a\nb', false)).toBe(true);
  });

  it('puts every value under its label at the larger text sizes', () => {
    expect(stacksValue('inline', 'abc', true)).toBe(true);
  });

  it('keeps the stacked layout stacked', () => {
    expect(stacksValue('stacked', 'abc', false)).toBe(true);
  });
});
