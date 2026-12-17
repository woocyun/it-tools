import { colorSchemeOverride, parseStoredAppearance } from './stored';

describe('parseStoredAppearance', () => {
  it('reads each saved choice', () => {
    expect(parseStoredAppearance('system')).toBe('system');
    expect(parseStoredAppearance('light')).toBe('light');
    expect(parseStoredAppearance('dark')).toBe('dark');
  });

  it('falls back to system when nothing usable is saved', () => {
    expect(parseStoredAppearance(null)).toBe('system');
    expect(parseStoredAppearance('')).toBe('system');
    expect(parseStoredAppearance('Dark')).toBe('system');
    expect(parseStoredAppearance('auto')).toBe('system');
  });
});

describe('colorSchemeOverride', () => {
  it('forces light or dark, and removes the override for system', () => {
    expect(colorSchemeOverride('light')).toBe('light');
    expect(colorSchemeOverride('dark')).toBe('dark');
    expect(colorSchemeOverride('system')).toBe('unspecified');
  });
});
