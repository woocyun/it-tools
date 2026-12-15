import { preview } from './preview';

describe('preview', () => {
  it('shows a short result in full', () => {
    expect(preview('fooBar')).toBe('fooBar');
    expect(preview('a\nb\nc\nd')).toBe('a\nb\nc\nd');
  });

  it('cuts a long result and ends it with an ellipsis', () => {
    expect(preview('x'.repeat(1000))).toBe(`${'x'.repeat(240)}…`);
    expect(preview('a\nb\nc\nd\ne\nf')).toBe('a\nb\nc\nd…');
  });

  it('does not cut an emoji in half', () => {
    expect(preview(`${'x'.repeat(239)}😀😀`)).toBe(`${'x'.repeat(239)}…`);
  });
});
