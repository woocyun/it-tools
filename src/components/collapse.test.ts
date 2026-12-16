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

  it('fits fewer characters on a row of larger text', () => {
    expect(collapse('x'.repeat(10 * 18), 10)).toHaveLength(10 * 18);
    expect(collapse('x'.repeat(10 * 18 + 1), 10)).toHaveLength(10 * 12);
    expect(collapse(lines(12), 10)).toBe(lines(12));
    expect(collapse(`${lines(6)}\n${'x'.repeat(200)}`, 10)).toBe(`${lines(6)}\n${'x'.repeat(60)}`);
  });

  it('counts empty lines', () => {
    expect(collapse('\n'.repeat(30))).toBe('\n'.repeat(11));
  });

  it('does not end on empty lines', () => {
    const blocks = Array.from({ length: 10 }, (_, index) => `[[block]]\nid = ${index}\n`).join('\n');
    expect(collapse(blocks)).toBe('[[block]]\nid = 0\n\n[[block]]\nid = 1\n\n[[block]]\nid = 2\n\n[[block]]\nid = 3');
    expect(collapse(`${lines(11)}\r\n\r\n${lines(20)}`)).toBe(lines(11));
  });

  it('does not cut an emoji in half', () => {
    const text = `${'x'.repeat(34 * 12 - 1)}${'😀'.repeat(400)}`;
    expect(collapse(text)).toBe('x'.repeat(34 * 12 - 1));
  });
});
