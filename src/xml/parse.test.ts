import { MAX_DEPTH, parseXml } from './parse';
import type { XmlElement } from './types';

function parse(text: string) {
  const result = parseXml(text);
  if (!result.ok) throw new Error(`Unexpected error: ${result.error.message}`);
  if (!result.document) throw new Error('No document');
  return { document: result.document, warnings: result.warnings };
}

function errorOf(text: string) {
  const result = parseXml(text);
  if (result.ok) throw new Error('Expected an error');
  return result.error;
}

describe('parseXml', () => {
  it('returns no document for empty input', () => {
    expect(parseXml('')).toEqual({ ok: true, document: null, warnings: [] });
    expect(parseXml(' \n\t')).toEqual({ ok: true, document: null, warnings: [] });
  });

  it('builds a tree that keeps every kind of node', () => {
    const { document } = parse(
      '\u{feff}<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE note>\n<!-- top -->\n' +
        '<note id=\'1\' lang="en"><?app keep this ?><to>A &amp; B</to><![CDATA[<raw> & ]]></note>\n<!-- end -->',
    );
    expect(document.nodes.map((node) => node.type)).toEqual(['declaration', 'doctype', 'comment', 'element', 'comment']);
    const root = document.root;
    expect(root.name).toBe('note');
    expect(root.attributes).toEqual([
      { name: 'id', raw: '1', value: '1', quote: "'" },
      { name: 'lang', raw: 'en', value: 'en', quote: '"' },
    ]);
    expect(root.children).toEqual([
      { type: 'pi', target: 'app', data: ' keep this ' },
      {
        type: 'element',
        name: 'to',
        attributes: [],
        selfClosing: false,
        children: [{ type: 'text', raw: 'A &amp; B', value: 'A & B' }],
      },
      { type: 'cdata', value: '<raw> & ' },
    ]);
  });

  it('decodes references and normalizes line endings and attribute whitespace', () => {
    const { document } = parse('<a b="x&#9;y\tz&#x41;&lt;">1\r\n2\r3&#13;&quot;&apos;&gt;</a>');
    expect(document.root.attributes[0].value).toBe('x\ty zA<');
    expect(document.root.children[0]).toEqual({ type: 'text', raw: '1\r\n2\r3&#13;&quot;&apos;&gt;', value: '1\n2\n3\r"\'>' });
  });

  it('accepts names outside ASCII and characters outside the BMP', () => {
    const { document } = parse('<\u{e9}l\u{e8}ve n\u{b7}m="\u{1f600}">\u{1f600}</\u{e9}l\u{e8}ve>');
    expect(document.root.name).toBe('\u{e9}l\u{e8}ve');
  });

  it.each([
    ['<a>', 1, 1, '<a> is not closed.'],
    ['<a>\n  <b></a>', 2, 6, 'Expected </b> to close <b> from line 2, but found </a>.'],
    ['<a></a></b>', 1, 8, '</b> has no matching start tag.'],
    ['<a></a><b/>', 1, 8, 'Only one root element is allowed, and <a> came first.'],
    ['<a x="1" x="2"/>', 1, 10, 'The attribute x appears twice in <a>.'],
    ['<a x=1/>', 1, 6, 'The value of the attribute x must be in quotes.'],
    ['<a x/>', 1, 5, 'Expected "=" after the attribute x.'],
    ['<a x="1"y="2"/>', 1, 9, 'Expected whitespace before this attribute.'],
    ['<a x="1/>', 1, 6, 'The value of the attribute x is not closed.'],
    ['<a x="<"/>', 1, 7, '"<" is not allowed in an attribute value. Write it as "&lt;".'],
    ['<a>&nbsp;</a>', 1, 4, expect.stringContaining('Unknown entity &nbsp;.')],
    ['<a b="&foo;"/>', 1, 7, expect.stringContaining('Unknown entity &foo;.')],
    ['<a>&amp</a>', 1, 4, '"&amp" is missing its closing ";".'],
    ['<a>fish & chips</a>', 1, 9, 'A "&" must start a reference. Write it as "&amp;".'],
    ['<a>&#0;</a>', 1, 4, '"&#0;" is not a character allowed in XML.'],
    ['<a>&#X41;</a>', 1, 4, '"&#X41;" is not a character allowed in XML.'],
    ['<a>]]></a>', 1, 4, '"]]>" is not allowed in text. Write it as "]]&gt;".'],
    ['<a>\u{1}</a>', 1, 4, 'The character U+0001 is not allowed in XML.'],
    ['hello', 1, 1, 'Text is not allowed before the root element.'],
    ['<a/>\n x', 2, 2, 'Text is not allowed after the root element.'],
    ['<!-- only -->', 1, 14, 'There is no root element.'],
    ['<a><!-- x -- y --></a>', 1, 11, 'Comments cannot contain "--".'],
    ['<a><!-- x</a>', 1, 4, 'This comment is not closed with "-->".'],
    ['<a><![CDATA[x</a>', 1, 4, 'This CDATA section is not closed with "]]>".'],
    ['<![CDATA[x]]><a/>', 1, 1, 'CDATA sections are only allowed inside the root element.'],
    [' <?xml version="1.0"?><a/>', 1, 2, 'The XML declaration is only allowed at the very start of the document.'],
    ['<?xml encoding="UTF-8"?><a/>', 1, 1, expect.stringContaining('The XML declaration needs version="1.0"')],
    ['<a/><!DOCTYPE a>', 1, 5, 'The DOCTYPE must come before the root element.'],
    ['< a/>', 1, 2, 'Expected an element name after "<". Write a "<" in text as "&lt;".'],
    ['<a></a >x', 1, 9, 'Text is not allowed after the root element.'],
    ['<a></a', 1, 7, 'Expected ">" to end </a>.'],
    ['<a', 1, 1, '<a> is not closed with ">".'],
  ])('reports %j at line %i, column %i', (text, line, column, message) => {
    expect(errorOf(text)).toEqual({ line, column, message });
  });

  it('counts columns in characters', () => {
    expect(errorOf('<a>\u{1f600}\u{1f600}&x</a>')).toMatchObject({ line: 1, column: 6 });
  });

  it('warns about undeclared namespace prefixes but reads the document', () => {
    const { document, warnings } = parse('<s:a xmlns:t="urn:t" xml:lang="en"><t:b u:c="1"/><s:d/></s:a>');
    expect(document.root.name).toBe('s:a');
    expect(warnings).toEqual([
      { line: 1, column: 2, message: 'The namespace prefix "s" is not declared.' },
      { line: 1, column: 41, message: 'The namespace prefix "u" is not declared.' },
    ]);
    expect(parse('<s:a xmlns:s="urn:s"><s:b/></s:a>').warnings).toEqual([]);
  });

  it('expands entities declared in the DOCTYPE', () => {
    const { document } = parse(
      '<!DOCTYPE a [\n<!ENTITY who "World">\n<!ENTITY hi "Hello, &who;&#33;">\n<!ENTITY who "ignored">\n' +
        '<!ELEMENT a (#PCDATA)>\n<!ATTLIST a b CDATA "d>">\n<!-- note -->\n]>\n<a b="&hi;">&hi;</a>',
    );
    expect(document.root.attributes[0].value).toBe('Hello, World!');
    expect(document.root.children[0]).toMatchObject({ raw: '&hi;', value: 'Hello, World!' });
  });

  it('keeps the DOCTYPE as written', () => {
    const doctype = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN"\n  "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">';
    const { document } = parse(`${doctype}\n<html/>`);
    expect(document.nodes[0]).toEqual({ type: 'doctype', name: 'html', raw: doctype });
  });

  it('never fetches external entities and keeps their references', () => {
    const { document, warnings } = parse('<!DOCTYPE a [<!ENTITY ext SYSTEM "file:///etc/passwd">]><a>&ext;</a>');
    expect(document.root.children[0]).toMatchObject({ value: '&ext;' });
    expect(warnings[0].message).toBe('&ext; is an external entity. It is never fetched and is kept as written.');
    expect(errorOf('<!DOCTYPE a [<!ENTITY ext SYSTEM "x">]><a b="&ext;"/>').message).toBe(
      '&ext; is an external entity, which is not allowed in an attribute value.',
    );
  });

  it('only warns about unknown entities when the DTD is not all here', () => {
    const { document, warnings } = parse('<!DOCTYPE html SYSTEM "x.dtd"><html>&nbsp;</html>');
    expect(document.root.children[0]).toMatchObject({ value: '&nbsp;' });
    expect(warnings[0]).toEqual({
      line: 1,
      column: 37,
      message: '&nbsp; is not declared here. It may be declared in a DTD that is not read.',
    });
  });

  it('stops a "billion laughs" expansion', () => {
    let doctype = '<!DOCTYPE lolz [\n<!ENTITY lol "lol">\n';
    for (let n = 1; n <= 9; n++) {
      const previous = n === 1 ? 'lol' : `lol${n - 1}`;
      doctype += `<!ENTITY lol${n} "${`&${previous};`.repeat(10)}">\n`;
    }
    const started = Date.now();
    const error = errorOf(`${doctype}]>\n<lolz>&lol9;</lolz>`);
    expect(error.message).toContain('billion laughs');
    expect(error.line).toBe(13);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('stops an expansion of empty entities', () => {
    let doctype = '<!DOCTYPE a [<!ENTITY e0 "">';
    for (let n = 1; n <= 9; n++) doctype += `<!ENTITY e${n} "${`&e${n - 1};`.repeat(10)}">`;
    expect(errorOf(`${doctype}]><a>&e9;</a>`).message).toContain('billion laughs');
  });

  it('refuses entities that refer to themselves', () => {
    expect(errorOf('<!DOCTYPE a [<!ENTITY x "&y;"><!ENTITY y "&x;">]><a>&x;</a>')).toEqual({
      line: 1,
      column: 53,
      message: 'The entity &x; refers to itself.',
    });
  });

  it('refuses markup from an entity in an attribute value', () => {
    expect(errorOf('<!DOCTYPE a [<!ENTITY m "<b/>">]><a c="&m;"/>').message).toBe(
      '&m; contains "<", which is not allowed in an attribute value.',
    );
  });

  it('reads deeply nested elements up to the limit', () => {
    const nested = (depth: number) => '<a>'.repeat(depth) + '</a>'.repeat(depth);
    let element: XmlElement = parse(nested(MAX_DEPTH)).document.root;
    let depth = 1;
    while (element.children.length > 0) {
      element = element.children[0] as XmlElement;
      depth++;
    }
    expect(depth).toBe(MAX_DEPTH);
    expect(errorOf(nested(MAX_DEPTH + 1)).message).toBe(`Elements are nested more than ${MAX_DEPTH} levels deep.`);
  });
});
