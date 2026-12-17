import { readFileSync } from 'fs';
import { join } from 'path';

import { POLICY } from './policy';

const PUBLISHED = readFileSync(join(__dirname, '../../PRIVACY.md'), 'utf8');

describe('privacy policy', () => {
  it('publishes every part of the in-app policy, word for word, in PRIVACY.md', () => {
    const missing = POLICY.filter(({ title, text }) => !PUBLISHED.includes(`## ${title}\n\n${text}\n`)).map(
      ({ title }) => title,
    );
    expect(missing).toEqual([]);
  });

  it('keeps the parts in the same order in both', () => {
    const headings = [...PUBLISHED.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
    const inApp = headings.filter((heading) => POLICY.some(({ title }) => title === heading));
    expect(inApp).toEqual(POLICY.map(({ title }) => title));
  });
});
