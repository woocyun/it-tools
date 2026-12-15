import { parseYaml } from './parse';
import { yamlToJs } from './to-js';

function firstDocument(text: string) {
  const result = parseYaml(text);
  if (!result.ok) throw new Error(result.error.message);
  return result.documents[0];
}

describe('yamlToJs', () => {
  it('gives numbers, and bigint only for integers that a number cannot hold', () => {
    expect(yamlToJs(firstDocument('small: 42\nbig: 9007199254740993\nfloat: 1.5\n'))).toEqual({
      ok: true,
      value: { small: 42, big: BigInt('9007199254740993'), float: 1.5 },
    });
  });

  it('gives every integer as a bigint with bigInts, so integers stay apart from floats', () => {
    expect(yamlToJs(firstDocument('int: 1\nfloat: 1.0\n'), { bigInts: true })).toEqual({
      ok: true,
      value: { int: BigInt(1), float: 1 },
    });
  });

  it('expands aliases and merge keys', () => {
    expect(yamlToJs(firstDocument('a: &a {x: 1}\nb:\n  <<: *a\n  y: 2\nc: [*a, *a]\n'))).toEqual({
      ok: true,
      value: { a: { x: 1 }, b: { x: 1, y: 2 }, c: [{ x: 1 }, { x: 1 }] },
    });
  });

  it('allows many aliases to a small node', () => {
    const text = `a: &a [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]\nb: [${Array(500).fill('*a').join(', ')}]\n`;
    const result = yamlToJs(firstDocument(text));
    expect(result.ok && (result.value as { b: unknown[] }).b).toHaveLength(500);
  });

  it('refuses to expand a billion laughs', () => {
    const lines = ['a: &a [lol, lol, lol, lol, lol, lol, lol, lol, lol, lol]'];
    for (let level = 1; level < 9; level++) {
      const name = String.fromCharCode(97 + level);
      lines.push(`${name}: &${name} [${Array(10).fill(`*${String.fromCharCode(96 + level)}`).join(', ')}]`);
    }
    const result = yamlToJs(firstDocument(lines.join('\n')));
    expect(result).toEqual({ ok: false, message: 'Expanding the aliases would make more than 100,000 values.' });
  });
});
