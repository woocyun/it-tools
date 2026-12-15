import { formatXml, keptNote, problemText } from './xml-formatter';

const pretty = { indent: '2', collapseEmpty: false } as const;

describe('formatXml', () => {
  it('formats and summarises a document', () => {
    const result = formatXml('<a><b>x</b><c><d/></c><p>mixed <i>text</i></p></a>', pretty);
    expect(result).toEqual({
      kind: 'ok',
      output: '<a>\n  <b>x</b>\n  <c>\n    <d/>\n  </c>\n  <p>mixed <i>text</i></p>\n</a>',
      root: 'a',
      elements: 6,
      keptAsWritten: 1,
      warnings: [],
    });
  });

  it('minifies', () => {
    expect(formatXml('<a>\n  <b/>\n</a>', { indent: null, collapseEmpty: false })).toMatchObject({ output: '<a><b/></a>' });
  });

  it('reports nothing for empty input', () => {
    expect(formatXml('  ', pretty)).toEqual({ kind: 'empty' });
  });

  it('reports errors with their position', () => {
    const result = formatXml('<a>\n<b></c>\n</a>', pretty);
    expect(result.kind).toBe('error');
    if (result.kind !== 'error') return;
    expect(problemText(result.error)).toBe('Line 2, column 4: Expected </b> to close <b> from line 2, but found </c>.');
  });

  it('passes warnings through', () => {
    expect(formatXml('<x:a/>', pretty)).toMatchObject({
      kind: 'ok',
      warnings: [{ line: 1, column: 2, message: 'The namespace prefix "x" is not declared.' }],
    });
  });
});

describe('keptNote', () => {
  it('says how many elements were left alone', () => {
    expect(keptNote(0)).toBeNull();
    expect(keptNote(1)).toBe(
      'Text is never changed: 1 element mixes text with other content or uses xml:space="preserve", so its content is kept as written.',
    );
    expect(keptNote(1200)).toContain('1,200 elements mix');
  });
});
