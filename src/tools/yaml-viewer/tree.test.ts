import { parseYaml } from '@/yaml/parse';

import { MAX_ENTRIES, treeLevel } from './tree';

function documentsOf(text: string) {
  const result = parseYaml(text);
  if (!result.ok) throw new Error(result.error.message);
  return result.documents;
}

const SAMPLE = `name: demo
version: 123456789012345678901234567890
ratio: 1.50
enabled: no
empty:
defaults: &defaults
  retries: 3
  tags: [a, b]
service:
  <<: *defaults
  notes: |
    first line
    second line
copy: *defaults
items:
  - one
  - !!str 2
  - {}
`;

describe('treeLevel', () => {
  it('lists the top level of a single document', () => {
    const level = treeLevel(documentsOf(SAMPLE), []);
    expect(level).toEqual({
      path: [],
      crumbs: [],
      total: 9,
      entries: [
        { label: 'name', detail: '"demo"', openable: false },
        { label: 'version', detail: '123456789012345678901234567890', openable: false },
        { label: 'ratio', detail: '1.50', openable: false },
        { label: 'enabled', detail: '"no"', openable: false },
        { label: 'empty', detail: 'null', openable: false },
        { label: 'defaults', detail: '&defaults Mapping, 2 keys', openable: true },
        { label: 'service', detail: 'Mapping, 2 keys', openable: true },
        { label: 'copy', detail: '*defaults \u2192 Mapping, 2 keys', openable: true },
        { label: 'items', detail: 'List, 3 items', openable: true },
      ],
    });
  });

  it('opens mappings, lists and aliases', () => {
    const documents = documentsOf(SAMPLE);
    expect(treeLevel(documents, [6]).entries).toEqual([
      { label: '<<', detail: '*defaults \u2192 Mapping, 2 keys', openable: true },
      { label: 'notes', detail: '"first line\u2026" (2 lines)', openable: false },
    ]);
    expect(treeLevel(documents, [7])).toMatchObject({
      path: [7],
      crumbs: ['copy'],
      entries: [
        { label: 'retries', detail: '3', openable: false },
        { label: 'tags', detail: 'List, 2 items', openable: true },
      ],
    });
    expect(treeLevel(documents, [8]).entries).toEqual([
      { label: '[0]', detail: '"one"', openable: false },
      { label: '[1]', detail: '!!str "2"', openable: false },
      { label: '[2]', detail: 'Empty mapping', openable: true },
    ]);
    expect(treeLevel(documents, [6, 0, 1])).toMatchObject({ crumbs: ['service', '<<', 'tags'] });
  });

  it('lists documents when there are several', () => {
    const documents = documentsOf('a: 1\n---\n- x\n--- plain\n');
    expect(treeLevel(documents, []).entries).toEqual([
      { label: 'Document 1', detail: 'Mapping, 1 key', openable: true },
      { label: 'Document 2', detail: 'List, 1 item', openable: true },
      { label: 'Document 3', detail: '"plain"', openable: false },
    ]);
    expect(treeLevel(documents, [1])).toMatchObject({ crumbs: ['Document 2'], entries: [{ label: '[0]' }] });
  });

  it('keeps the part of a path that still leads somewhere', () => {
    const documents = documentsOf('a:\n  b: [1]\n');
    expect(treeLevel(documents, [0, 0, 0]).path).toEqual([0, 0]);
    expect(treeLevel(documents, [5]).path).toEqual([]);
  });

  it('stops where an entry has a different label from when it was opened', () => {
    const documents = documentsOf('a:\n  b: [1]\nc: [2]\n');
    expect(treeLevel(documents, [0, 0], ['a', 'b']).path).toEqual([0, 0]);
    expect(treeLevel(documents, [0, 0], ['a', 'x']).path).toEqual([0]);
    expect(treeLevel(documents, [0, 0], ['list', 'b']).path).toEqual([]);
  });

  it('has no entries for a single scalar', () => {
    expect(treeLevel(documentsOf('just text\n'), [])).toEqual({ path: [], crumbs: [], entries: [], total: 0 });
  });

  it('shortens long values and keys that are not text', () => {
    const long = 'x'.repeat(100);
    const [entry, complex] = treeLevel(documentsOf(`key: ${long}\n? [a, b]\n: 1\n`), []).entries;
    expect(entry.detail).toBe(`"${'x'.repeat(60)}\u2026"`);
    expect(complex.label).toBe('[ list ]');
  });

  it(`lists at most ${MAX_ENTRIES} entries`, () => {
    const text = Array.from({ length: 500 }, (_, index) => `- ${index}`).join('\n');
    const level = treeLevel(documentsOf(text), []);
    expect(level.total).toBe(500);
    expect(level.entries).toHaveLength(MAX_ENTRIES);
  });

  it('does not expand a billion laughs', () => {
    const lines = ['a: &a [lol, lol, lol, lol, lol, lol, lol, lol, lol, lol]'];
    for (let level = 1; level < 9; level++) {
      const name = String.fromCharCode(97 + level);
      lines.push(`${name}: &${name} [${Array(10).fill(`*${String.fromCharCode(96 + level)}`).join(', ')}]`);
    }
    const documents = documentsOf(lines.join('\n'));
    expect(treeLevel(documents, [8, 0, 0]).entries[0]).toEqual({ label: '[0]', detail: '*f \u2192 List, 10 items', openable: true });
  });
});
