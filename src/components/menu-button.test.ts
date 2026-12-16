import { menuLabel } from './menu-button';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

describe('menuLabel', () => {
  it('marks the current choice with a check', () => {
    expect(menuLabel('SHA-256', true)).toBe('✓ SHA-256');
  });

  it('leaves the other choices as they are', () => {
    expect(menuLabel('SHA-512', false)).toBe('SHA-512');
  });
});
