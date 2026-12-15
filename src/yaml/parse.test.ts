import { parseYaml } from './parse';
import { stringifyYaml } from './stringify';

function documentsOf(text: string, version?: '1.2' | '1.1') {
  const result = parseYaml(text, { version });
  if (!result.ok) throw new Error(result.error.message);
  return result.documents;
}

describe('parseYaml', () => {
  it('reads nothing from empty text or only comments', () => {
    expect(parseYaml('')).toEqual({ ok: true, documents: [], warnings: [] });
    expect(documentsOf('# just a comment\n')).toHaveLength(0);
  });

  it('reads every document in a stream', () => {
    const documents = documentsOf('a: 1\n---\n- x\n- y\n...\n--- plain\n');
    expect(documents.map((document) => document.toJS())).toEqual([{ a: BigInt(1) }, ['x', 'y'], 'plain']);
  });

  it('reads block and flow styles and multi-line strings', () => {
    const [document] = documentsOf(
      'flow: {a: [1, 2], b: "two"}\nliteral: |\n  one\n  two\nfolded: >-\n  three\n  four\nplain: five\n  six\n',
    );
    expect(document.toJS()).toEqual({
      flow: { a: [BigInt(1), BigInt(2)], b: 'two' },
      literal: 'one\ntwo\n',
      folded: 'three four',
      plain: 'five six',
    });
  });

  it('resolves anchors, aliases and merge keys', () => {
    const [document] = documentsOf('base: &base {x: 1}\ncopy: *base\nmerged:\n  <<: *base\n  y: 2\n');
    expect(document.toJS()).toEqual({
      base: { x: BigInt(1) },
      copy: { x: BigInt(1) },
      merged: { x: BigInt(1), y: BigInt(2) },
    });
  });

  it('reads yes and no as strings in YAML 1.2 and as booleans in YAML 1.1', () => {
    const text = 'a: yes\nb: no\nc: on\nd: true\ne: 010\n';
    expect(documentsOf(text, '1.2')[0].toJS()).toEqual({ a: 'yes', b: 'no', c: 'on', d: true, e: BigInt(10) });
    expect(documentsOf(text, '1.1')[0].toJS()).toEqual({ a: true, b: false, c: true, d: true, e: BigInt(8) });
  });

  it('follows a %YAML directive over the chosen version', () => {
    expect(documentsOf('%YAML 1.1\n---\na: yes\n', '1.2')[0].toJS()).toEqual({ a: true });
  });

  it('keeps every digit of a large integer', () => {
    const [document] = documentsOf('id: 123456789012345678901234567890\n');
    expect(document.toJS()).toEqual({ id: BigInt('123456789012345678901234567890') });
  });

  it('gives the line and column of an error', () => {
    expect(parseYaml('a: 1\nb: c: d\n')).toEqual({
      ok: false,
      error: { line: 2, column: 4, message: 'Nested mappings are not allowed in compact mappings.' },
      warnings: [],
    });
    const unclosed = parseYaml('list: [1, 2\n');
    expect(unclosed.ok).toBe(false);
    if (!unclosed.ok) expect(unclosed.error).toMatchObject({ line: 2, column: 1 });
  });

  it('reports an error in a later document', () => {
    const result = parseYaml('a: 1\n---\nb: [\n');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.line).toBeGreaterThanOrEqual(3);
  });

  it('counts columns in characters', () => {
    const result = parseYaml('"\u{1F600}": x: y\n');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatchObject({ line: 1, column: 6 });
  });

  it('warns about a repeated key and keeps the document', () => {
    const result = parseYaml('a: 1\nb: 2\na: 3\n');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings).toEqual([{ line: 3, column: 1, message: 'This key is repeated. The last value is used.' }]);
    expect(result.documents[0].toJS()).toEqual({ a: BigInt(3), b: BigInt(2) });
    expect(stringifyYaml(result.documents)).toBe('a: 1\nb: 2\na: 3\n');
  });

  it('warns when aliases would expand into a very large document, quickly', () => {
    const lines = ['a: &a ["lol", "lol", "lol", "lol", "lol", "lol", "lol", "lol", "lol", "lol"]'];
    for (let level = 1; level < 9; level++) {
      const name = String.fromCharCode(97 + level);
      const previous = String.fromCharCode(96 + level);
      lines.push(`${name}: &${name} [${Array(10).fill(`*${previous}`).join(', ')}]`);
    }
    const started = Date.now();
    const result = parseYaml(`${lines.join('\n')}\n`);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatchObject({ line: 9 });
    expect(result.warnings[0].message).toMatch(/more than 100,000 values/);
  });

  it('reads many aliases quickly', () => {
    const items = Array.from({ length: 5000 }, (_, index) => `k${index}: *a`).join('\n');
    const started = Date.now();
    const result = parseYaml(`base: &a {x: 1}\n${items}\n`);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(result.ok && result.warnings).toEqual([]);
  });

  it('does not warn about a few aliases', () => {
    const result = parseYaml('a: &a [1, 2, 3]\nb: *a\nc: *a\n');
    expect(result.ok && result.warnings).toEqual([]);
  });
});

describe('parseYaml errors', () => {
  it('reports an alias with no anchor before it', () => {
    expect(parseYaml('a: 1\nb: *nope\n')).toEqual({
      ok: false,
      error: { line: 2, column: 4, message: 'There is no anchor "&nope" before this alias.' },
      warnings: [],
    });
  });

  it('explains common mistakes', () => {
    const messages = ['a:\n\tb: 1\n', 'a: "x\n', 'key: [a, b]]\n', 'a:\n  b: 1\n c: 2\n'].map((text) => {
      const result = parseYaml(text);
      return result.ok ? null : result.error;
    });
    expect(messages).toEqual([
      { line: 2, column: 1, message: 'Tabs are not allowed as indentation.' },
      { line: 2, column: 1, message: 'This string is not closed.' },
      { line: 1, column: 12, message: 'Unexpected "]".' },
      { line: 3, column: 1, message: 'All mapping items must start at the same column.' },
    ]);
  });

  it('warns about an alias inside its own anchor', () => {
    const result = parseYaml('a: &a [1, *a]\n');
    expect(result.ok && result.warnings).toEqual([
      { line: 1, column: 11, message: 'This alias refers to the node it is in, so it would expand forever.' },
    ]);
  });

  it('warns about an unknown tag', () => {
    const result = parseYaml('a: !!foo x\n');
    expect(result.ok && result.warnings).toEqual([
      { line: 1, column: 4, message: 'Unresolved tag: tag:yaml.org,2002:foo.' },
    ]);
  });
});

describe('repeated keys', () => {
  function warningsOf(text: string) {
    const result = parseYaml(text);
    return result.ok ? result.warnings.map(({ line, column }) => [line, column]) : result.error;
  }

  it('compares keys by value', () => {
    expect(warningsOf('1: a\n0x1: b\n"1": c\n')).toEqual([[2, 1]]);
    expect(warningsOf('{a: 1, b: 2, a: 3}\n')).toEqual([[1, 14]]);
    expect(warningsOf('outer:\n  a: 1\ninner:\n  a: 2\n')).toEqual([]);
  });

  it('allows several merge keys', () => {
    expect(warningsOf('x: &x {a: 1}\ny: &y {b: 2}\nz:\n  <<: *x\n  <<: *y\n')).toEqual([]);
  });

  it('checks a large mapping quickly', () => {
    const text = Array.from({ length: 20000 }, (_, index) => `key${index}: ${index}`).join('\n');
    const started = Date.now();
    expect(warningsOf(`${text}\nkey5: again\n`)).toEqual([[20001, 1]]);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
