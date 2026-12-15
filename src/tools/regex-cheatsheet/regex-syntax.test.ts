import { filterSections, indexSections, splitDescription } from '@/cheatsheet/cheatsheet';

import { exampleText, regexSections, type RegexEntry } from './regex-syntax';

const entries: RegexEntry[] = regexSections.flatMap((section) => section.entries);

function find(query: string): string[] {
  return filterSections(indexSections(regexSections), query).flatMap((section) => section.entries.map((e) => e.command));
}

describe('regex sections', () => {
  it('are well formed', () => {
    expect(regexSections.length).toBeGreaterThanOrEqual(11);
    for (const section of regexSections) {
      expect(section.title).not.toBe('');
      expect(section.entries.length).toBeGreaterThan(0);
      for (const entry of section.entries) {
        expect(entry.command).not.toBe('');
        expect(entry.description).toMatch(/\.$/);
        // Backticks mark code, so each description needs them in pairs.
        expect(entry.description.split('`').length % 2).toBe(1);
        for (const keyword of entry.keywords ?? []) expect(keyword).toBe(keyword.toLowerCase());
      }
    }
  });

  it('have no command twice', () => {
    const commands = entries.map((entry) => entry.command);
    expect(new Set(commands).size).toBe(commands.length);
  });

  it('cover the sections asked for', () => {
    expect(regexSections.map((section) => section.title)).toEqual([
      'Characters and escapes',
      'Character classes',
      'Unicode property escapes',
      'Anchors and boundaries',
      'Quantifiers',
      'Groups and backreferences',
      'Lookahead and lookbehind',
      'Alternation',
      'Flags',
      'Replacement patterns',
      'Common patterns',
    ]);
  });
});

describe('examples', () => {
  const tried = entries.filter((entry) => entry.tryIt);

  it('keep the global flag on, so the regex tester lists every match', () => {
    for (const entry of tried) if (entry.tryIt!.flags !== undefined) expect(entry.tryIt!.flags).toContain('g');
  });

  it('are given for most entries', () => {
    expect(tried.length).toBeGreaterThan(entries.length * 0.7);
  });

  it.each(tried.map((entry) => [entry.command, entry] as const))('%s compiles and does what its example says', (_, entry) => {
    const example = entry.tryIt!;
    const pattern = example.pattern ?? entry.command;
    const flags = example.flags ?? '';
    const regex = new RegExp(pattern, flags.replace('g', '').replace('y', ''));
    // Backticks would break the code marks of the example line.
    expect(example.text).not.toContain('`');
    if (example.replacement !== undefined) {
      expect(example.text.replace(new RegExp(pattern, example.flags ?? 'g'), example.replacement)).toBe(example.result);
    } else {
      expect(regex.exec(example.text)?.[0]).toBe(example.match);
    }
    for (const rejected of example.rejects ?? []) expect(regex.test(rejected)).toBe(false);
    expect(entry.example).toBe(exampleText(example));
  });

  it('read naturally', () => {
    expect(exampleText({ text: 'Room 42', match: '42' })).toBe('Finds `42` in `Room 42`');
    expect(exampleText({ text: '255', match: '255', rejects: ['256', '01'] })).toBe('Finds `255` in `255`, not in `256` or `01`');
    expect(exampleText({ text: 'a-b', replacement: '$&', result: 'a-b' })).toBe('`a-b` becomes `a-b`');
    expect(splitDescription(exampleText({ text: '(?<y>x)', match: 'x' }), null).map((s) => s.kind)).toEqual([
      'text',
      'code',
      'text',
      'code',
    ]);
  });
});

describe('unsupported features', () => {
  const warned = entries.filter((entry) => entry.warning);

  it('are the ones the app engine refuses', () => {
    expect(warned.map((entry) => entry.command)).toEqual(['(?<n>a)|(?<n>b)', 'v', '(?i:abc)']);
    for (const entry of warned) expect(entry.tryIt).toBeUndefined();
  });
});

describe('search', () => {
  it('finds entries by syntax, words and keywords', () => {
    expect(find(String.raw`\d`)).toContain(String.raw`\d`);
    expect(find('lazy')).toContain('.+?');
    expect(find('not preceded')).toEqual([String.raw`(?<!\$)\b\d+`]);
    expect(find('email')).toEqual([String.raw`^[^\s@]+@[^\s@]+\.[^\s@]+$`]);
    expect(find('$<name>')).toContain('$<name>');
    expect(find('unicode sets')).toEqual(['v']);
    expect(find('zzz nothing')).toEqual([]);
  });
});
