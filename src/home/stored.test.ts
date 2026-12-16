import { parseStoredView } from './stored';

describe('parseStoredView', () => {
  it('reads each saved view', () => {
    expect(parseStoredView('all')).toBe('all');
    expect(parseStoredView('categories')).toBe('categories');
  });

  it('falls back to categories when nothing usable is saved', () => {
    expect(parseStoredView(null)).toBe('categories');
    expect(parseStoredView('')).toBe('categories');
    expect(parseStoredView('something else')).toBe('categories');
  });
});
