import {
  convertList,
  readItems,
  sortItems,
  splitItems,
  toCsvRow,
  toJsonArray,
  toMarkdownList,
  toSqlList,
  unescapeSeparator,
  writeItems,
  type InputOptions,
  type OutputOptions,
} from './list-converter';

const plain: InputOptions = {
  split: 'line',
  customSplit: '',
  trim: false,
  removeEmpty: false,
  removeDuplicates: false,
  sort: 'none',
  reverse: false,
  letterCase: 'keep',
};

const custom: OutputOptions = { format: 'custom', separator: ', ', prefix: '', suffix: '', open: '', close: '' };

describe('splitItems', () => {
  it('has no items for empty input', () => {
    for (const split of ['line', 'comma', 'semicolon', 'tab', 'whitespace', 'custom'] as const) {
      expect(splitItems('', split, ';')).toEqual([]);
    }
  });

  it('splits lines written with any line ending', () => {
    expect(splitItems('a\r\nb\nc\rd', 'line', '')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('does not count a final line break as an empty item', () => {
    expect(splitItems('a\r\nb\r\n', 'line', '')).toEqual(['a', 'b']);
    expect(splitItems('a\n\n', 'line', '')).toEqual(['a', '']);
    expect(splitItems('\n', 'line', '')).toEqual(['']);
  });

  it('splits on commas, semicolons and tabs', () => {
    expect(splitItems('a,b,,c', 'comma', '')).toEqual(['a', 'b', '', 'c']);
    expect(splitItems('a;b', 'semicolon', '')).toEqual(['a', 'b']);
    expect(splitItems('a\tb', 'tab', '')).toEqual(['a', 'b']);
  });

  it('splits on any run of whitespace, ignoring it at the ends', () => {
    expect(splitItems('  a \t b\r\n\nc  ', 'whitespace', '')).toEqual(['a', 'b', 'c']);
    expect(splitItems(' \n ', 'whitespace', '')).toEqual([]);
  });

  it('splits on a custom separator, reading escapes', () => {
    expect(splitItems('a | b | c', 'custom', ' | ')).toEqual(['a', 'b', 'c']);
    expect(splitItems('a\tb', 'custom', '\\t')).toEqual(['a', 'b']);
    expect(splitItems('a.b', 'custom', '.')).toEqual(['a', 'b']);
  });

  it('keeps the whole input as one item when the custom separator is empty', () => {
    expect(splitItems('a,b', 'custom', '')).toEqual(['a,b']);
  });
});

describe('unescapeSeparator', () => {
  it('reads \\n, \\t and \\\\ and keeps other backslashes', () => {
    expect(unescapeSeparator('\\n')).toBe('\n');
    expect(unescapeSeparator('\\t')).toBe('\t');
    expect(unescapeSeparator('\\\\n')).toBe('\\n');
    expect(unescapeSeparator('\\x')).toBe('\\x');
    expect(unescapeSeparator(', ')).toBe(', ');
  });
});

describe('sortItems', () => {
  it('leaves the order alone with no sort', () => {
    expect(sortItems(['b', 'a'], 'none')).toEqual(['b', 'a']);
  });

  it('sorts A to Z and Z to A ignoring case for the order', () => {
    expect(sortItems(['banana', 'Apple', 'cherry'], 'az')).toEqual(['Apple', 'banana', 'cherry']);
    expect(sortItems(['banana', 'Apple', 'cherry'], 'za')).toEqual(['cherry', 'banana', 'Apple']);
  });

  it('puts item2 before item10 in natural order but not A to Z', () => {
    const items = ['item10', 'item2', 'item1'];
    expect(sortItems(items, 'natural')).toEqual(['item1', 'item2', 'item10']);
    expect(sortItems(items, 'az')).toEqual(['item1', 'item10', 'item2']);
  });

  it('sorts accented letters with their base letter', () => {
    const e = String.fromCharCode(0xe9);
    expect(sortItems(['f', `${e}t${e}`, 'e'], 'az')).toEqual(['e', `${e}t${e}`, 'f']);
  });

  it('sorts by length in characters, keeping the order of ties', () => {
    const emoji = String.fromCodePoint(0x1f600);
    expect(sortItems(['ccc', 'b', emoji + emoji, 'a'], 'length')).toEqual(['b', 'a', emoji + emoji, 'ccc']);
  });

  it('does not change the list it was given', () => {
    const items = ['b', 'a'];
    sortItems(items, 'az');
    expect(items).toEqual(['b', 'a']);
  });
});

describe('readItems', () => {
  it('trims each item', () => {
    expect(readItems('  a \n\tb', { ...plain, trim: true }).items).toEqual(['a', 'b']);
  });

  it('removes empty items, after trimming', () => {
    expect(readItems('a\n\n  \nb', { ...plain, removeEmpty: true }).items).toEqual(['a', '  ', 'b']);
    expect(readItems('a\n\n  \nb', { ...plain, removeEmpty: true, trim: true }).items).toEqual(['a', 'b']);
  });

  it('removes duplicates, keeping the first', () => {
    expect(readItems('b\na\nb\nc\na', { ...plain, removeDuplicates: true }).items).toEqual(['b', 'a', 'c']);
  });

  it('changes case before removing duplicates', () => {
    expect(readItems('A\na', { ...plain, removeDuplicates: true }).items).toEqual(['A', 'a']);
    expect(readItems('A\na', { ...plain, removeDuplicates: true, letterCase: 'lower' }).items).toEqual(['a']);
    expect(readItems(`Stra${String.fromCharCode(0xdf)}e\nx`, { ...plain, letterCase: 'upper' }).items).toEqual(['STRASSE', 'X']);
  });

  it('reverses after sorting', () => {
    expect(readItems('b\na\nc', { ...plain, reverse: true }).items).toEqual(['c', 'a', 'b']);
    expect(readItems('b\na\nc', { ...plain, sort: 'az', reverse: true }).items).toEqual(['c', 'b', 'a']);
  });

  it('counts the items before any were removed', () => {
    const result = readItems('a\n\na\nb', { ...plain, removeEmpty: true, removeDuplicates: true });
    expect(result).toEqual({ before: 4, items: ['a', 'b'] });
  });

  it('handles Windows line endings with trimming off', () => {
    expect(readItems('a\r\nb\r\n', plain).items).toEqual(['a', 'b']);
  });
});

describe('toJsonArray', () => {
  it('writes an empty array', () => {
    expect(toJsonArray([])).toBe('[]');
  });

  it('escapes quotes, backslashes and control characters', () => {
    expect(toJsonArray(['say "hi"', 'C:\\dir', 'a\tb\nc'])).toBe('["say \\"hi\\"","C:\\\\dir","a\\tb\\nc"]');
  });

  it('keeps unicode as it is', () => {
    const text = 'caf' + String.fromCharCode(0xe9) + String.fromCodePoint(0x1f600);
    expect(JSON.parse(toJsonArray([text]))).toEqual([text]);
  });
});

describe('toSqlList', () => {
  it('quotes each item and doubles single quotes', () => {
    expect(toSqlList(['a', "O'Brien"])).toBe("('a', 'O''Brien')");
  });

  it('writes empty parentheses for no items', () => {
    expect(toSqlList([])).toBe('()');
  });
});

describe('toMarkdownList', () => {
  it('writes one bullet per item', () => {
    expect(toMarkdownList(['a', 'b'])).toBe('- a\n- b');
  });

  it('keeps each item on one line', () => {
    expect(toMarkdownList(['a\r\nb'])).toBe('- a b');
  });
});

describe('toCsvRow', () => {
  it('quotes fields as RFC 4180 does', () => {
    expect(toCsvRow(['a', 'b,c', 'say "hi"', 'x\ny'])).toBe('a,"b,c","say ""hi""","x\ny"');
  });

  it('writes nothing for no items', () => {
    expect(toCsvRow([])).toBe('');
  });
});

describe('writeItems', () => {
  it('joins with the separator, reading escapes', () => {
    expect(writeItems(['a', 'b'], custom)).toBe('a, b');
    expect(writeItems(['a', 'b'], { ...custom, separator: '\\n' })).toBe('a\nb');
    expect(writeItems(['a', 'b'], { ...custom, separator: '\\t' })).toBe('a\tb');
    expect(writeItems(['a', 'b'], { ...custom, separator: '|' })).toBe('a|b');
    expect(writeItems(['a', 'b'], { ...custom, separator: '' })).toBe('ab');
  });

  it('puts the prefix and suffix around each item and wraps the list', () => {
    const options = { ...custom, prefix: '"', suffix: '"', open: '[', close: ']' };
    expect(writeItems(['a', 'b'], options)).toBe('["a", "b"]');
    expect(writeItems([], options)).toBe('[]');
  });

  it('uses the preset formats', () => {
    expect(writeItems(['a'], { ...custom, format: 'json' })).toBe('["a"]');
    expect(writeItems(['a'], { ...custom, format: 'sql' })).toBe("('a')");
    expect(writeItems(['a'], { ...custom, format: 'markdown' })).toBe('- a');
    expect(writeItems(['a', 'b'], { ...custom, format: 'csv' })).toBe('a,b');
  });
});

describe('convertList', () => {
  it('turns pasted lines into an SQL list', () => {
    const input: InputOptions = { ...plain, trim: true, removeEmpty: true, removeDuplicates: true, sort: 'natural' };
    const result = convertList(' id10\r\nid2\r\n\r\nid2\r\n', input, { ...custom, format: 'sql' });
    expect(result).toEqual({ before: 4, items: ['id2', 'id10'], output: "('id2', 'id10')" });
  });
});
