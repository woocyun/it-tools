import { parseJson, type JsonNode } from '@/json/parse';
import { printJson } from '@/json/print';

import { isElementName, jsonToXml, toXmlName, xmlToJson, type JsonToXmlOptions, type XmlToJsonOptions } from './json-mapping';
import { MAX_DEPTH, parseXml } from './parse';
import type { XmlDocument } from './types';

function json(text: string): JsonNode {
  const result = parseJson(text);
  if (!result.ok || result.node === null) throw new Error('The test input is not JSON');
  return result.node;
}

function documentOf(text: string): XmlDocument {
  const result = parseXml(text);
  if (!result.ok || !result.document) throw new Error(`Not XML: ${text}`);
  return result.document;
}

const MINIFIED: JsonToXmlOptions = { rootName: 'root', indent: null, declaration: false };

function toXml(text: string, options: Partial<JsonToXmlOptions> = {}): string {
  const result = jsonToXml(json(text), { ...MINIFIED, ...options });
  if (!result.ok) throw new Error(result.message);
  return result.xml;
}

function problem(text: string, options: Partial<JsonToXmlOptions> = {}): string {
  const result = jsonToXml(json(text), { ...MINIFIED, ...options });
  if (result.ok) throw new Error(`Expected a problem, got ${result.xml}`);
  return result.message;
}

const TYPED: XmlToJsonOptions = { types: true, alwaysArrays: false };

function toJson(xml: string, options: Partial<XmlToJsonOptions> = {}): string {
  return printJson(xmlToJson(documentOf(xml), { ...TYPED, ...options }).node, { indent: null, sortKeys: false }) ?? '';
}

/** JSON to XML and back, as minified JSON. */
function roundTrip(text: string, options: Partial<XmlToJsonOptions> = {}, indent: JsonToXmlOptions['indent'] = '2') {
  return toJson(toXml(text, { indent, declaration: true }), options);
}

const minified = (text: string) => printJson(json(text), { indent: null, sortKeys: false });

describe('jsonToXml', () => {
  it('uses a single key as the root element', () => {
    expect(toXml('{"note": {"to": "Ana", "from": "Ben"}}')).toBe('<note><to>Ana</to><from>Ben</from></note>');
  });

  it('puts anything else inside a root element with the given name', () => {
    expect(toXml('{"a": 1, "b": 2}')).toBe('<root><a>1</a><b>2</b></root>');
    expect(toXml('"hi"', { rootName: 'doc' })).toBe('<doc>hi</doc>');
    expect(toXml('[1, [2, 3]]')).toBe('<root><item>1</item><item><item>2</item><item>3</item></item></root>');
    expect(toXml('{"list": [1, 2]}')).toBe('<root><list>1</list><list>2</list></root>');
    expect(toXml('{"@id": 1}')).toBe('<root id="1"/>');
    expect(toXml('{}')).toBe('<root/>');
    expect(jsonToXml(json('{"a": 1}'), MINIFIED)).toMatchObject({ root: 'a', wrapped: false });
    expect(jsonToXml(json('[]'), MINIFIED)).toMatchObject({ root: 'root', wrapped: true });
  });

  it('refuses a root name that is not an XML name', () => {
    expect(problem('[1]', { rootName: '' })).toBe('Enter a name for the root element.');
    expect(problem('[1]', { rootName: '1st' })).toBe('"1st" is not a valid XML element name for the root.');
    expect(problem('[1]', { rootName: 'a b' })).toBe('"a b" is not a valid XML element name for the root.');
    expect(toXml('[1]', { rootName: 'ns:list' })).toBe('<ns:list><item>1</item></ns:list>');
  });

  it('maps attributes, text, arrays, null and empty values', () => {
    expect(
      toXml(
        '{"book": {"@id": "b1", "@year": 2024, "@new": true, "title": "XML", "tag": ["a", "b"], "none": null, ' +
          '"blank": "", "empty": {}, "nothing": [], "price": {"@currency": "EUR", "#text": 12.5}}}',
      ),
    ).toBe(
      '<book id="b1" year="2024" new="true"><title>XML</title><tag>a</tag><tag>b</tag><none/><blank></blank>' +
        '<empty/><price currency="EUR">12.5</price></book>',
    );
  });

  it('writes #text where its key is', () => {
    expect(toXml('{"p": {"b": "bold", "#text": " and plain"}}')).toBe('<p><b>bold</b> and plain</p>');
  });

  it('keeps every digit of numbers as written', () => {
    expect(toXml('{"n": [12345678901234567890123, -0.10, 1E+400]}')).toBe(
      '<root><n>12345678901234567890123</n><n>-0.10</n><n>1E+400</n></root>',
    );
  });

  it('escapes text and attribute values', () => {
    expect(toXml(String.raw`{"a": {"@q": "\"<&>'\t\n", "#text": "<b> & ]]> \r\n"}}`)).toBe(
      '<a q="&quot;&lt;&amp;>\'&#9;&#10;">&lt;b&gt; &amp; ]]&gt; &#13;\n</a>',
    );
  });

  it('indents with the shared printer and adds the declaration', () => {
    expect(toXml('{"a": {"b": [1, 2]}}', { indent: '2', declaration: true })).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n<a>\n  <b>1</b>\n  <b>2</b>\n</a>',
    );
    expect(toXml('{"a": {"b": 1}}', { indent: 'tab' })).toBe('<a>\n\t<b>1</b>\n</a>');
    expect(toXml('{"a": {"b": 1}}', { indent: '4' })).toBe('<a>\n    <b>1</b>\n</a>');
  });

  it('replaces characters that cannot be in a name and reports each renamed key once', () => {
    const result = jsonToXml(
      json('{"first name": 1, "2nd": 2, "": 3, "a/b": 4, "first name": 5, "-x": 6, ":a": 7, "a:b:c": 8, "@my id": 9, "#other": 10}'),
      MINIFIED,
    );
    expect(result).toEqual({
      ok: true,
      xml:
        '<root my_id="9"><first_name>1</first_name><_2nd>2</_2nd><_>3</_><a_b>4</a_b><first_name>5</first_name>' +
        '<_-x>6</_-x><_a>7</_a><a_b_c>8</a_b_c><_other>10</_other></root>',
      root: 'root',
      wrapped: true,
      renamed: [
        { key: 'first name', name: 'first_name' },
        { key: '2nd', name: '_2nd' },
        { key: '', name: '_' },
        { key: 'a/b', name: 'a_b' },
        { key: '-x', name: '_-x' },
        { key: ':a', name: '_a' },
        { key: 'a:b:c', name: 'a_b_c' },
        { key: 'my id', name: 'my_id' },
        { key: '#other', name: '_other' },
      ],
    });
  });

  it('decides which names are kept', () => {
    for (const name of ['a', 'soap:Body', '_x', 'a-b.c', 'caf\u00e9', '\u65e5\u672c']) {
      expect(isElementName(name)).toBe(true);
      expect(toXmlName(name)).toBe(name);
    }
    for (const name of ['', '1', 'a b', 'a:', ':a', 'a:b:c', '.x']) expect(isElementName(name)).toBe(false);
    expect(toXmlName('\u{1F600}')).toBe('\u{1F600}');
    expect(toXmlName('a\u00d7b')).toBe('a_b');
  });

  it('gives a short message for values it cannot map', () => {
    expect(problem('{"a": {"@id": {"x": 1}}}')).toBe(
      'a.@id: An attribute can only hold a string, number, true or false, not an object.',
    );
    expect(problem('{"a": {"@id": [1]}}')).toBe(
      'a.@id: An attribute can only hold a string, number, true or false, not an array.',
    );
    expect(problem('{"a": {"@id": null}}')).toBe(
      'a.@id: An attribute can only hold a string, number, true or false, not null.',
    );
    expect(problem('{"a": [{"#text": {"b": 1}}]}')).toBe(
      'root.a[0].#text: #text can only hold a string, number, true or false, not an object.',
    );
    expect(problem('{"a": {"@id": 1, "@id": 2}}')).toBe('a.@id: the attribute "id" appears twice in one element.');
    expect(problem('{"a": {"@b c": 1, "@b_c": 2}}')).toBe('a.@b_c: the attribute "b_c" appears twice in one element.');
    expect(problem(String.raw`{"a": "x\u0001"}`)).toBe('a: holds U+0001, a character XML cannot hold.');
    expect(problem(String.raw`{"a": {"@b": "\ud800"}}`)).toBe('a.@b: holds U+D800, a character XML cannot hold.');
  });

  it('refuses nesting deeper than the XML parser reads, and writes what it reads', () => {
    const nested = (depth: number) => '{"a":'.repeat(depth) + '1' + '}'.repeat(depth);
    const deepest = toXml(nested(MAX_DEPTH));
    expect(parseXml(deepest).ok).toBe(true);
    expect(problem(nested(MAX_DEPTH + 1))).toMatch(/nested more than 500 elements deep/);
    expect(problem(nested(100_000))).toMatch(/nested more than 500 elements deep/);
  });
});

describe('xmlToJson', () => {
  it('gives an object with the root element as its key', () => {
    expect(toJson('<a>x</a>')).toBe('{"a":"x"}');
    expect(toJson('<a/>')).toBe('{"a":null}');
    expect(toJson('<a></a>')).toBe('{"a":""}');
  });

  it('reads attributes, repeated elements and text', () => {
    expect(
      toJson('<book id="b1" n="2"><t>A</t><tag>x</tag><other/><tag>y</tag><p c="1">9</p></book>'),
    ).toBe('{"book":{"@id":"b1","@n":2,"t":"A","tag":["x","y"],"other":null,"p":{"@c":1,"#text":9}}}');
  });

  it('reads numbers and true/false only when asked', () => {
    expect(toJson('<a><n>12345678901234567890123</n><b>true</b><s>007</s><e> 1</e></a>')).toBe(
      '{"a":{"n":12345678901234567890123,"b":true,"s":"007","e":" 1"}}',
    );
    expect(toJson('<a x="1"><n>1</n><b>false</b></a>', { types: false })).toBe(
      '{"a":{"@x":"1","n":"1","b":"false"}}',
    );
  });

  it('makes every child element an array when asked, but not attributes, text or the root', () => {
    expect(toJson('<a id="1"><b>1</b><c><d/></c>t</a>', { alwaysArrays: true })).toBe(
      '{"a":{"@id":1,"b":[1],"c":[{"d":[null]}],"#text":"t"}}',
    );
  });

  it('joins text and CDATA, drops layout whitespace, comments and processing instructions', () => {
    const document = documentOf(
      '<?xml version="1.0"?><!-- top --><?pi top?><p>\n  Hello <b>you</b><![CDATA[ & <them> ]]><!-- c --><?x y?>\n</p>',
    );
    const result = xmlToJson(document, TYPED);
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe(
      '{"p":{"#text":"\\n  Hello  & <them> ","b":"you"}}',
    );
    expect(result.comments).toBe(2);
    expect(result.processingInstructions).toBe(2);
    expect(toJson('<a>\n  <b>1</b>\n</a>')).toBe('{"a":{"b":1}}');
    expect(toJson('<a><![CDATA[  ]]><b/></a>')).toBe('{"a":{"#text":"  ","b":null}}');
    expect(toJson('<a> <!-- c --> </a>')).toBe('{"a":"  "}');
  });

  it('keeps qualified names and namespace declarations as written', () => {
    expect(toJson('<s:Env xmlns:s="urn:s" xmlns="urn:d"><s:Body><x/></s:Body></s:Env>')).toBe(
      '{"s:Env":{"@xmlns:s":"urn:s","@xmlns":"urn:d","s:Body":{"x":null}}}',
    );
  });

  it('decodes references and escapes strings for JSON', () => {
    expect(toJson('<a q="&lt;&#9;">"&amp;&#x1F600;\\</a>')).toBe(
      '{"a":{"@q":"<\\t","#text":"\\"&\u{1F600}\\\\"}}',
    );
  });
});

describe('JSON to XML to JSON', () => {
  const covered = [
    '{"a":"text"}',
    '{"a":null}',
    '{"a":""}',
    '{"a":12345678901234567890123}',
    '{"a":-1.50e+3}',
    '{"a":true}',
    '{"a":{"@id":"x1","@n":5,"@ok":false,"b":"1st","c":[1,"two",null,{"d":"e"}],"f":{"@g":"h"}}}',
    '{"a":{"@lang":"en","#text":"Hello"}}',
    '{"p":{"#text":"Hello ","b":"you"}}',
    String.raw`{"a":{"@q":"tab\there\nline \"q\" 'a' <&>","#text":"  <x> & ]]> \r\n end  "}}`,
    '{"soap:Env":{"@xmlns:soap":"urn:s","soap:Body":{"m":"1 2"}}}',
    '{"caf\u00e9":{"\u65e5\u672c":"\u{1F600}"}}',
  ];

  it.each(covered)('gives back %s', (text) => {
    expect(roundTrip(text)).toBe(minified(text));
    expect(roundTrip(text, {}, null)).toBe(minified(text));
    expect(roundTrip(text, {}, 'tab')).toBe(minified(text));
  });

  it('gives back arrays of one item with alwaysArrays', () => {
    const text = '{"a":{"b":[{"c":["x"]}],"d":[1,2]}}';
    expect(roundTrip(text, { alwaysArrays: true })).toBe(minified(text));
    expect(roundTrip(text)).toBe('{"a":{"b":{"c":"x"},"d":[1,2]}}');
  });

  it('gives back a wrapped document under the root key', () => {
    expect(roundTrip('{"a":1,"b":{"c":[true,false]}}')).toBe('{"root":{"a":1,"b":{"c":[true,false]}}}');
    expect(roundTrip('"plain"')).toBe('{"root":"plain"}');
    expect(roundTrip('[1,2,3]')).toBe('{"root":{"item":[1,2,3]}}');
  });

  it('gives back strings as strings without types', () => {
    const text = '{"a":{"@n":"5","b":["true","007","x"]}}';
    expect(roundTrip(text, { types: false })).toBe(minified(text));
  });

  it('changes only what the documented limits say', () => {
    expect(roundTrip('{"a":{"n":"42","e":{},"z":[],"o":{"#text":"t"},"w":"x"}}')).toBe(
      '{"a":{"n":42,"e":null,"o":"t","w":"x"}}',
    );
    expect(roundTrip('{"a":{"b":1,"c":2,"b":3}}')).toBe('{"a":{"b":[1,3],"c":2}}');
    expect(roundTrip('{"a":[[1,2],3]}')).toBe('{"root":{"a":[{"item":[1,2]},3]}}');
    expect(roundTrip('{"first name":"x"}')).toBe('{"first_name":"x"}');
  });
});
