import { REVEAL_MARGIN, revealOffset } from './reveal-offset';

describe('revealOffset', () => {
  it('does not scroll when the field is clear of the keyboard', () => {
    expect(revealOffset({ top: 200, bottom: 300 }, 100, 500)).toBe(0);
    expect(revealOffset({ top: 200, bottom: 500 - REVEAL_MARGIN }, 100, 500)).toBe(0);
  });

  it('scrolls a field under the keyboard up to just above it', () => {
    expect(revealOffset({ top: 400, bottom: 600 }, 100, 500)).toBe(100 + REVEAL_MARGIN);
  });

  it('scrolls a field that is partly under the keyboard', () => {
    expect(revealOffset({ top: 300, bottom: 520 }, 100, 500)).toBe(20 + REVEAL_MARGIN);
  });

  it('keeps the top of a field taller than the visible area below the header', () => {
    expect(revealOffset({ top: 300, bottom: 900 }, 100, 500)).toBe(300 - 100 - REVEAL_MARGIN);
  });

  it('does not scroll back down a field already under the header', () => {
    expect(revealOffset({ top: 50, bottom: 600 }, 100, 500)).toBe(0);
  });
});
