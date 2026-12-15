import { preview } from './preview';

describe('preview', () => {
  it('gives short text back as it is', () => {
    for (const text of ['', 'a', 'a\nb\n', 'a'.repeat(20_000), 'a\n'.repeat(499) + 'a']) {
      expect(preview(text)).toBe(text);
    }
  });

  it('cuts after 500 lines', () => {
    expect(preview('a\n'.repeat(1_000))).toBe('a\n'.repeat(499) + 'a');
  });

  it('cuts a long line', () => {
    expect(preview('a'.repeat(50_000))).toHaveLength(20_000);
  });

  it('does not cut an emoji in half', () => {
    expect(preview('a' + '😀'.repeat(20_000))).toBe('a' + '😀'.repeat(9_999));
  });
});
