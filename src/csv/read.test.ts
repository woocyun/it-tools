import { readCsv } from './read';
import { writeCsv, type Delimiter } from './write';

function rows(text: string, delimiter: Delimiter = ',') {
  const result = readCsv(text, delimiter);
  if (!result.ok) throw new Error(result.error.message);
  return result.rows;
}

function error(text: string, delimiter: Delimiter = ',') {
  const result = readCsv(text, delimiter);
  if (result.ok) throw new Error('Expected an error');
  return result.error;
}

describe('readCsv', () => {
  it('reads plain records with any line ending', () => {
    const expected = [
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ];
    expect(rows('a,b\r\n1,2\r\n3,4')).toEqual(expected);
    expect(rows('a,b\n1,2\n3,4\n')).toEqual(expected);
    expect(rows('a,b\r1,2\r3,4\r\n')).toEqual(expected);
  });

  it('reads nothing from empty text', () => {
    expect(rows('')).toEqual([]);
  });

  it('keeps empty fields and blank lines', () => {
    expect(rows(',a,,')).toEqual([['', 'a', '', '']]);
    expect(rows('a\n\nb')).toEqual([['a'], [''], ['b']]);
    expect(rows('a\r\n\r\n')).toEqual([['a'], ['']]);
  });

  it('reads quoted fields with delimiters, quotes and line breaks', () => {
    expect(rows('"a,b","say ""hi""","one\r\ntwo"\r\nx,"",y')).toEqual([
      ['a,b', 'say "hi"', 'one\r\ntwo'],
      ['x', '', 'y'],
    ]);
    expect(rows('""""')).toEqual([['"']]);
    expect(rows('"a"')).toEqual([['a']]);
  });

  it('keeps a quote inside a field that does not start with one', () => {
    expect(rows('5" floppy,ok')).toEqual([['5" floppy', 'ok']]);
  });

  it('keeps spaces', () => {
    expect(rows(' a , b ')).toEqual([[' a ', ' b ']]);
  });

  it('uses the chosen delimiter only', () => {
    expect(rows('a;b,c\n1;2', ';')).toEqual([
      ['a', 'b,c'],
      ['1', '2'],
    ]);
    expect(rows('a\tb\t"c\td"', '\t')).toEqual([['a', 'b', 'c\td']]);
  });

  it('ignores a byte order mark at the start', () => {
    expect(rows(String.fromCharCode(0xfeff) + 'a,b')).toEqual([['a', 'b']]);
  });

  it('points at a quoted field that is not closed', () => {
    expect(error('a,b\n1,"two\nthree')).toEqual({ message: 'This quoted field is not closed.', line: 2, column: 3 });
  });

  it('points at text after a closing quote', () => {
    const problem = error('a,"b"c');
    expect(problem.line).toBe(1);
    expect(problem.column).toBe(6);
    expect(problem.message).toMatch(/^Expected a comma or a line break after the closing quote/);
    expect(error('"a"b', ';').message).toMatch(/^Expected a semicolon/);
    expect(error('"a"b', '\t').message).toMatch(/^Expected a tab/);
  });

  it('reads back what writeCsv writes', () => {
    const table = [
      ['id', 'text', 'empty'],
      ['1', 'comma, "quote"', ''],
      ['2', 'line\r\nbreak\nand\rmore', ''],
      ['3', ';\t', '='],
    ];
    for (const delimiter of [',', ';', '\t'] as const) {
      for (const lineEnding of ['\r\n', '\n'] as const) {
        expect(rows(writeCsv(table, { delimiter, lineEnding }), delimiter)).toEqual(table);
      }
    }
  });
});
