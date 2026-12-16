import { toolHref } from './tool-href';

describe('toolHref', () => {
  it('opens a tool in the Tools tab from the Tools tab', () => {
    expect(toolHref(['(tools)'], 'uuid-generator')).toEqual({
      pathname: '/tool/[id]',
      params: { id: 'uuid-generator' },
    });
    expect(toolHref(['(tools)', 'tool', '[id]'], 'hash-text')).toEqual({
      pathname: '/tool/[id]',
      params: { id: 'hash-text' },
    });
  });

  it('keeps a tool opened from Favorites in the Favorites tab', () => {
    expect(toolHref(['favorites'], 'uuid-generator')).toEqual({
      pathname: '/favorites/tool/[id]',
      params: { id: 'uuid-generator' },
    });
    expect(toolHref(['favorites', 'tool', '[id]'], 'regex-tester', { pattern: 'a+' })).toEqual({
      pathname: '/favorites/tool/[id]',
      params: { pattern: 'a+', id: 'regex-tester' },
    });
  });

  it('uses the Tools tab route anywhere else', () => {
    expect(toolHref([], 'slugify')).toEqual({ pathname: '/tool/[id]', params: { id: 'slugify' } });
    expect(toolHref(['settings'], 'slugify')).toEqual({ pathname: '/tool/[id]', params: { id: 'slugify' } });
  });
});
