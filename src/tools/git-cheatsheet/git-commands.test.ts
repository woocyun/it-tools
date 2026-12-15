import { filterSections, indexSections, splitDescription, splitPlaceholders } from '@/cheatsheet/cheatsheet';

import { gitSections } from './git-commands';

const entries = gitSections.flatMap((section) => section.entries);
const indexed = indexSections(gitSections);

function found(query: string): string[] {
  return filterSections(indexed, query).flatMap((section) => section.entries.map((entry) => entry.command));
}

describe('gitSections', () => {
  it('has the expected sections, each with entries', () => {
    expect(gitSections.map((section) => section.title)).toEqual([
      'Setup and config',
      'Starting a repository',
      'Staging and committing',
      'Branches',
      'Merging and rebasing',
      'Remotes',
      'History and diffs',
      'Undoing things',
      'Stashing',
      'Tags',
      'How do I…',
    ]);
    for (const section of gitSections) expect(section.entries.length).toBeGreaterThan(0);
  });

  it('has well-formed entries', () => {
    for (const entry of entries) {
      expect(entry.command).toMatch(/^git [a-z]/);
      expect(entry.command).toBe(entry.command.trim());
      expect(entry.description).toMatch(/^[A-Z].*\.$/);
      expect(entry.description.split('`').length % 2).toBe(1);
      if (entry.warning !== undefined) {
        expect(entry.warning).toMatch(/^[A-Z].*\.$/);
        expect(entry.warning.split('`').length % 2).toBe(1);
      }
      for (const keyword of entry.keywords ?? []) expect(keyword).toBe(keyword.toLowerCase());
    }
  });

  it('does not repeat a command within a section', () => {
    for (const section of gitSections) {
      const commands = section.entries.map((entry) => entry.command);
      expect(new Set(commands).size).toBe(commands.length);
    }
  });

  it('marks every placeholder', () => {
    for (const entry of entries) {
      const code = [
        ...splitPlaceholders(entry.command),
        ...splitDescription(entry.description).filter((segment) => segment.kind !== 'text'),
        ...splitDescription(entry.warning ?? '').filter((segment) => segment.kind !== 'text'),
      ];
      // Outside a marked placeholder no angle bracket may remain, so none is left unmarked.
      for (const segment of code.filter((s) => s.kind === 'code')) expect([entry.command, segment.text]).toEqual([entry.command, expect.not.stringMatching(/[<>]/)]);
      // Plain description text does not name placeholders either: they belong in backticks.
      const prose = [...splitDescription(entry.description), ...splitDescription(entry.warning ?? '')];
      for (const segment of prose.filter((s) => s.kind === 'text')) {
        expect([entry.command, segment.text]).toEqual([entry.command, expect.not.stringMatching(/[<>]/)]);
      }
    }
  });

  it('warns on commands that rewrite history or discard work', () => {
    const risky = [/reset --hard/, /reset --soft/, /^git reset HEAD~1$/, /rebase (<branch>|-i)/, /--amend/, /restore (<file>|\.)$/, /clean -fd/, /branch -D/, /force/, /stash drop/];
    for (const entry of entries) {
      if (risky.some((pattern) => pattern.test(entry.command))) expect([entry.command, entry.warning]).toEqual([entry.command, expect.any(String)]);
    }
  });

  it('names the older forms of switch and restore', () => {
    const text = entries.map((entry) => entry.description).join('\n');
    expect(text).toContain('`git checkout -b <branch>`');
    expect(text).toContain('`git checkout -- <file>`');
    expect(text).toContain('`git reset HEAD <file>`');
  });
});

describe('searching the Git cheatsheet', () => {
  it('finds commands by name, task and older form', () => {
    expect(found('switch -c')).toEqual(['git switch -c <branch>']);
    expect(found('checkout -b')).toEqual(['git switch -c <branch>']);
    expect(found('unstage')).toContain('git restore --staged <file>');
    expect(found('reflog')).toContain('git reflog');
    expect(found('rename branch')).toContain('git branch -m <new-name>');
    expect(found('delete remote branch')).toContain('git push origin --delete <branch>');
    expect(found('author')).toContain('git commit --amend --no-edit --reset-author');
  });

  it('finds every stash command by its section', () => {
    expect(filterSections(indexed, 'stashing').map((section) => section.title)).toEqual(['Stashing']);
    expect(found('stashing')).toHaveLength(gitSections.find((s) => s.title === 'Stashing')!.entries.length);
  });

  it('finds nothing for nonsense', () => {
    expect(found('qwertyuiop')).toEqual([]);
  });
});
