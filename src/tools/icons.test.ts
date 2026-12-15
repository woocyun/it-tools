import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

// Reads each tool's index.ts rather than importing the registry, because the
// registry pulls in every screen and some of them need native modules.
function toolIcons(): { id: string; icon: string }[] {
  return readdirSync(__dirname)
    .filter((entry) => statSync(join(__dirname, entry)).isDirectory())
    .map((id) => {
      const source = readFileSync(join(__dirname, id, 'index.ts'), 'utf8');
      const match = /^\s*icon:\s*'([^']+)'/m.exec(source);
      if (!match) throw new Error(`No icon found in ${id}/index.ts`);
      return { id, icon: match[1] };
    });
}

describe('tool icons', () => {
  it('finds an icon for every tool', () => {
    expect(toolIcons().length).toBeGreaterThan(0);
  });

  it('gives every tool its own icon', () => {
    const toolsByIcon = new Map<string, string[]>();
    for (const { id, icon } of toolIcons()) {
      toolsByIcon.set(icon, [...(toolsByIcon.get(icon) ?? []), id]);
    }
    const shared = [...toolsByIcon]
      .filter(([, ids]) => ids.length > 1)
      .map(([icon, ids]) => `${icon}: ${ids.join(', ')}`);
    expect(shared).toEqual([]);
  });
});
