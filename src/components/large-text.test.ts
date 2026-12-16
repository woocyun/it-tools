import { isLargeText } from './large-text';

describe('isLargeText', () => {
  it('is off up to extra-extra-extra-large', () => {
    for (const scale of [0.82, 1, 1.12, 1.24, 1.35]) expect(isLargeText(scale)).toBe(false);
  });

  it('is on at the accessibility sizes', () => {
    for (const scale of [1.65, 1.94, 2.35, 2.76, 3.12]) expect(isLargeText(scale)).toBe(true);
  });
});
