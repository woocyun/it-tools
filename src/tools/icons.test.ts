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

// Reads categories.ts as text for the same reason.
function categoryIcons(): { id: string; icon: string }[] {
  const source = readFileSync(join(__dirname, 'categories.ts'), 'utf8');
  return [...source.matchAll(/\{\s*id:\s*'([^']+)'[^}]*?\bicon:\s*'([^']+)'/g)].map(([, id, icon]) => ({ id, icon }));
}

describe('tool icons', () => {
  it('finds an icon for every tool', () => {
    expect(toolIcons().length).toBeGreaterThan(0);
  });

  it('finds an icon for every category', () => {
    const source = readFileSync(join(__dirname, 'categories.ts'), 'utf8');
    const declared = source.match(/\{\s*id:\s*'/g) ?? [];
    expect(categoryIcons().length).toBeGreaterThan(0);
    expect(categoryIcons()).toHaveLength(declared.length);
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

  it('gives no tool the icon of a category', () => {
    const categoryByIcon = new Map(categoryIcons().map(({ id, icon }) => [icon, id]));
    const shared = toolIcons()
      .filter(({ icon }) => categoryByIcon.has(icon))
      .map(({ id, icon }) => `${icon}: tool ${id}, category ${categoryByIcon.get(icon)}`);
    expect(shared).toEqual([]);
  });
});
