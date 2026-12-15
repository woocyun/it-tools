import { filterSections, indexSections, splitDescription, splitPlaceholders, type CheatsheetEntry, type CheatsheetSection } from './cheatsheet';

const sections: CheatsheetSection[] = [
  {
    title: 'Branches',
    entries: [
      { command: 'git switch <branch>', description: 'Moves to a branch.', keywords: ['checkout'] },
      { command: 'git branch -D <branch>', description: 'Deletes a branch.', warning: 'Loses unmerged commits.' },
    ],
  },
  { title: 'Stashing', entries: [{ command: 'git stash', description: 'Sets changes aside with `git stash`.' }] },
];
const indexed = indexSections(sections);

function commands(query: string): string[] {
  return filterSections(indexed, query).flatMap((section) => section.entries.map((entry) => entry.command));
}

describe('splitPlaceholders', () => {
  it('marks angle-bracket names', () => {
    expect(splitPlaceholders('git mv <old-path> <new-path>')).toEqual([
      { text: 'git mv ', kind: 'code' },
      { text: '<old-path>', kind: 'placeholder' },
      { text: ' ', kind: 'code' },
      { text: '<new-path>', kind: 'placeholder' },
    ]);
    expect(splitPlaceholders('stash@{<n>}').map((s) => s.kind)).toEqual(['code', 'placeholder', 'code']);
  });

  it('leaves other angle brackets alone, and everything when the pattern is null', () => {
    expect(splitPlaceholders('(?<Name>x) a < b')).toEqual([{ text: '(?<Name>x) a < b', kind: 'code' }]);
    expect(splitPlaceholders('(?<name>x)', null)).toEqual([{ text: '(?<name>x)', kind: 'code' }]);
  });
});

describe('splitDescription', () => {
  it('marks code between backticks', () => {
    expect(splitDescription('Older form: `git checkout <branch>`.')).toEqual([
      { text: 'Older form: ', kind: 'text' },
      { text: 'git checkout ', kind: 'code' },
      { text: '<branch>', kind: 'placeholder' },
      { text: '.', kind: 'text' },
    ]);
  });
});

describe('filterSections', () => {
  it('keeps everything for an empty query', () => {
    expect(filterSections(indexed, '  ')).toEqual(sections);
  });

  it('searches commands, descriptions, warnings, keywords and section titles', () => {
    expect(commands('SWITCH')).toEqual(['git switch <branch>']);
    expect(commands('deletes')).toEqual(['git branch -D <branch>']);
    expect(commands('unmerged')).toEqual(['git branch -D <branch>']);
    expect(commands('checkout')).toEqual(['git switch <branch>']);
    expect(commands('stashing')).toEqual(['git stash']);
  });

  it('needs every word and drops empty sections', () => {
    expect(commands('branch moves')).toEqual(['git switch <branch>']);
    expect(filterSections(indexed, 'stash').map((s) => s.title)).toEqual(['Stashing']);
    expect(commands('stash branch zzz')).toEqual([]);
  });
});

describe('examples and extra entry fields', () => {
  type Tagged = CheatsheetEntry & { tag: string };
  const tagged: CheatsheetSection<Tagged>[] = [
    {
      title: 'Patterns',
      entries: [
        { command: 'a+', description: 'One or more.', example: 'In `caat` matches `aa`', tag: 'one' },
        { command: 'b?', description: 'Optional.', tag: 'two' },
      ],
    },
  ];

  it('searches the example without its backticks', () => {
    const found = filterSections(indexSections(tagged), 'caat');
    expect(found.flatMap((s) => s.entries.map((e) => e.command))).toEqual(['a+']);
  });

  it('keeps the extra fields of the entries it returns', () => {
    const found = filterSections(indexSections(tagged), 'optional');
    expect(found[0].entries[0].tag).toBe('two');
  });
});
