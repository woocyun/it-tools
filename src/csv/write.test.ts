import { escapeFormula, looksLikeFormula, quoteField, writeCsv } from './write';

describe('quoteField', () => {
  it('leaves plain fields alone', () => {
    expect(quoteField('hello world', ',')).toBe('hello world');
    expect(quoteField('', ',')).toBe('');
    expect(quoteField(' padded ', ',')).toBe(' padded ');
  });

  it('quotes fields with the delimiter, quotes or line breaks', () => {
    expect(quoteField('a,b', ',')).toBe('"a,b"');
    expect(quoteField('say "hi"', ',')).toBe('"say ""hi"""');
    expect(quoteField('one\ntwo', ',')).toBe('"one\ntwo"');
    expect(quoteField('one\r\ntwo', ',')).toBe('"one\r\ntwo"');
    expect(quoteField('cr\r', ',')).toBe('"cr\r"');
    expect(quoteField('"', ',')).toBe('""""');
  });

  it('only quotes for the delimiter in use', () => {
    expect(quoteField('a,b', ';')).toBe('a,b');
    expect(quoteField('a;b', ';')).toBe('"a;b"');
    expect(quoteField('a;b', ',')).toBe('a;b');
    expect(quoteField('a\tb', '\t')).toBe('"a\tb"');
    expect(quoteField('a\tb', ',')).toBe('a\tb');
  });
});

describe('writeCsv', () => {
  const rows = [
    ['name', 'note'],
    ['Ada', 'likes "math", a lot'],
    ['Linus', 'two\nlines'],
  ];

  it('separates records with CRLF and ends without a line break', () => {
    expect(writeCsv(rows, { delimiter: ',', lineEnding: '\r\n' })).toBe(
      'name,note\r\nAda,"likes ""math"", a lot"\r\nLinus,"two\nlines"',
    );
  });

  it('can use LF and other delimiters', () => {
    expect(writeCsv(rows, { delimiter: ';', lineEnding: '\n' })).toBe(
      'name;note\nAda;"likes ""math"", a lot"\nLinus;"two\nlines"',
    );
    expect(writeCsv([['a', 'b c'], ['1', '2']], { delimiter: '\t', lineEnding: '\n' })).toBe('a\tb c\n1\t2');
  });

  it('writes nothing for no rows', () => {
    expect(writeCsv([], { delimiter: ',', lineEnding: '\r\n' })).toBe('');
  });

  it('writes a row with a single empty field as an empty line', () => {
    expect(writeCsv([['a'], [''], ['b']], { delimiter: ',', lineEnding: '\n' })).toBe('a\n\nb');
  });
});

describe('formulas', () => {
  it('finds fields a spreadsheet would read as a formula', () => {
    for (const field of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1']) {
      expect(looksLikeFormula(field)).toBe(true);
    }
    for (const field of ['', 'a=1', ' =1', "'=1", '1-1']) {
      expect(looksLikeFormula(field)).toBe(false);
    }
  });

  it('puts a single quote in front of them', () => {
    expect(escapeFormula('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")');
    expect(escapeFormula('-5')).toBe("'-5");
    expect(escapeFormula('plain')).toBe('plain');
  });
});
