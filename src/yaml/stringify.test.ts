import { parseYaml } from './parse';
import { stringifyYaml, valueToYaml } from './stringify';

function reformat(text: string, options?: Parameters<typeof stringifyYaml>[1], version?: '1.1' | '1.2') {
  const result = parseYaml(text, { version });
  if (!result.ok) throw new Error(result.error.message);
  return stringifyYaml(result.documents, options);
}

describe('stringifyYaml', () => {
  it('re-indents with 2 or 4 spaces', () => {
    const text = 'a:\n      b:\n         - 1\n         - 2\n';
    expect(reformat(text, { indent: 2 })).toBe('a:\n  b:\n    - 1\n    - 2\n');
    expect(reformat(text, { indent: 4 })).toBe('a:\n    b:\n        - 1\n        - 2\n');
  });

  it('keeps comments, anchors, aliases, tags and string styles', () => {
    const text = '# top\na: &x "quoted" # note\nb: *x\nc: !!str "12"\nd: |\n  one\n  two\n';
    expect(reformat(text)).toBe(text);
  });

  it('keeps numbers as written', () => {
    const text = 'a: 1.50\nb: 0x1F\nc: 3.14159265358979323846\nd: 123456789012345678901234567890\ne: 1e3\nf: .inf\n';
    expect(reformat(text)).toBe(text);
  });

  it('keeps YAML 1.1 numbers and booleans as written', () => {
    const text = 'a: 0777\nb: 1:30\nc: yes\nd: Off\n';
    expect(reformat(text, {}, '1.1')).toBe(text);
  });

  it('separates documents with ---', () => {
    expect(reformat('a: 1\n---\nb: 2\n--- 3\n')).toBe('a: 1\n---\nb: 2\n---\n3\n');
  });

  it('expands flow collections when asked', () => {
    const text = 'a: {b: [1, 2], c: {}}\n';
    expect(reformat(text)).toBe('a: { b: [ 1, 2 ], c: {} }\n');
    expect(reformat(text, { expandFlow: true })).toBe('a:\n  b:\n    - 1\n    - 2\n  c: {}\n');
  });

  it('does not change the parsed documents', () => {
    const result = parseYaml('a: [1]\n');
    if (!result.ok) throw new Error(result.error.message);
    stringifyYaml(result.documents, { expandFlow: true });
    expect(stringifyYaml(result.documents)).toBe('a: [ 1 ]\n');
  });

  it('does not fold long lines', () => {
    const long = 'word '.repeat(40).trim();
    expect(reformat(`a: ${long}\n`)).toBe(`a: ${long}\n`);
  });

  it('does not expand aliases', () => {
    const text = 'a: &a [1, 2]\nb: [*a, *a, *a]\n';
    expect(reformat(text)).toBe('a: &a [ 1, 2 ]\nb: [ *a, *a, *a ]\n');
  });
});

describe('valueToYaml', () => {
  it('prints a value in block style and quotes strings that look like other types', () => {
    expect(valueToYaml({ a: [1, 'yes', '12'], b: { c: null } })).toBe('a:\n  - 1\n  - "yes"\n  - "12"\nb:\n  c: null\n');
  });

  it('prints a bigint with every digit', () => {
    expect(valueToYaml({ id: BigInt('123456789012345678901234567890') }, { indent: 4 })).toBe(
      'id: 123456789012345678901234567890\n',
    );
  });
});

describe('valueToYaml options', () => {
  it('quotes strings that YAML 1.1 would misread, unless asked not to', () => {
    const value = ['yes', 'no', 'on', 'off', 'y', '012', '1:30', '2001-12-14', '12', 'true', 'null', 'text'];
    expect(valueToYaml(value)).toBe(
      '- "yes"\n- "no"\n- "on"\n- "off"\n- "y"\n- "012"\n- "1:30"\n- "2001-12-14"\n- "12"\n- "true"\n- "null"\n- text\n',
    );
    expect(valueToYaml(value, { quoteYaml11: false })).toBe(
      '- yes\n- no\n- on\n- off\n- y\n- "012"\n- 1:30\n- 2001-12-14\n- "12"\n- "true"\n- "null"\n- text\n',
    );
  });

  it('writes short collections of plain values on one line when asked', () => {
    const value = new Map<string, unknown>([
      ['point', new Map([['w', 1], ['h', 2]])],
      ['tags', ['a', 'b']],
      ['nested', [[1, 2], [3]]],
      ['empty', []],
      ['lines', ['one\ntwo']],
      ['long', Array.from({ length: 20 }, (_, index) => index)],
    ]);
    expect(valueToYaml(value, { shortFlow: true })).toBe(
      `point: { w: 1, h: 2 }\ntags: [ a, b ]\nnested:\n  - [ 1, 2 ]\n  - [ 3 ]\nempty: []\nlines:\n  - |-\n    one\n    two\nlong:\n${Array.from({ length: 20 }, (_, index) => `  - ${index}\n`).join('')}`,
    );
  });

  it('keeps the order of a Map, even keys that look like numbers', () => {
    expect(valueToYaml(new Map([['b', 1], ['2', 2], ['a', 3]]))).toBe('b: 1\n"2": 2\na: 3\n');
  });
});
