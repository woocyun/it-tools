import { collapse } from './collapse';

const lines = (count: number) => Array.from({ length: count }, (_, index) => `line ${index + 1}`).join('\n');

describe('collapse', () => {
  it('leaves short texts alone', () => {
    expect(collapse('')).toBe('');
    expect(collapse('one line')).toBe('one line');
    expect(collapse(lines(18))).toBe(lines(18));
  });

  it('keeps the first twelve lines of a longer one', () => {
    expect(collapse(lines(19))).toBe(lines(12));
    expect(collapse(lines(5000))).toBe(lines(12));
  });

  it('counts how a long line wraps', () => {
    expect(collapse('x'.repeat(34 * 18))).toHaveLength(34 * 18);
    expect(collapse('x'.repeat(34 * 18 + 1))).toHaveLength(34 * 12);
    expect(collapse(`${lines(10)}\n${'x'.repeat(5000)}`)).toBe(`${lines(10)}\n${'x'.repeat(34 * 2)}`);
  });

  it('counts empty lines', () => {
    expect(collapse('\n'.repeat(30))).toBe('\n'.repeat(11));
  });

  it('does not cut an emoji in half', () => {
    const text = `${'x'.repeat(34 * 12 - 1)}${'😀'.repeat(400)}`;
    expect(collapse(text)).toBe('x'.repeat(34 * 12 - 1));
  });
});
