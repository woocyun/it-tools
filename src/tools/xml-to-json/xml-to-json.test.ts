import { parseJson } from '@/json/parse';
import { jsonToXml } from '@/xml/json-mapping';

import { convertXmlToJson, leftOutNote, problemText, type ConvertOptions } from './xml-to-json';

const OPTIONS: ConvertOptions = { types: false, alwaysArrays: false, indent: null };

/** The JSON for some XML, minified unless the options say otherwise. */
function json(xml: string, options: Partial<ConvertOptions> = {}): string {
  const result = convertXmlToJson(xml, { ...OPTIONS, ...options });
  if (result.kind !== 'ok') throw new Error(`Expected JSON, got ${JSON.stringify(result)}`);
  return result.json;
}

/** XML to JSON, back to XML and to JSON again. */
function twice(xml: string, options: Partial<ConvertOptions> = {}): string {
  const parsed = parseJson(json(xml, options));
  if (!parsed.ok || parsed.node === null) throw new Error('The JSON did not parse');
  const back = jsonToXml(parsed.node, { rootName: 'root', indent: '2', declaration: true });
  if (!back.ok) throw new Error(back.message);
  return json(back.xml, options);
}

describe('convertXmlToJson', () => {
  it('does nothing with empty input', () => {
    expect(convertXmlToJson('  \n', OPTIONS)).toEqual({ kind: 'empty' });
  });

  it('gives well-formedness errors with their line and column', () => {
    const result = convertXmlToJson('<a>\n  <b></c>\n</a>', OPTIONS);
    expect(result.kind).toBe('error');
    if (result.kind === 'error') expect(result.message).toMatch(/^Line 2, column \d+: /);
  });

  it('refuses external entities and keeps parse warnings', () => {
    const result = convertXmlToJson('<!DOCTYPE a [<!ENTITY e SYSTEM "file:///etc/passwd">]><a>&e;</a>', OPTIONS);
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.json).toBe('{"a":"&e;"}');
      expect(result.warnings.length).toBe(1);
    }
  });

  it('refuses entities that expand too far', () => {
    const levels = ['<!ENTITY a0 "xxxxxxxxxx">'];
    for (let n = 1; n < 10; n++) levels.push(`<!ENTITY a${n} "${`&a${n - 1};`.repeat(10)}">`);
    const result = convertXmlToJson(`<!DOCTYPE r [${levels.join('')}]><r>&a9;</r>`, OPTIONS);
    expect(result.kind).toBe('error');
  });

  it('warns about undeclared namespace prefixes and keeps names as written', () => {
    const result = convertXmlToJson('<x:a><y:b>1</y:b></x:a>', OPTIONS);
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.json).toBe('{"x:a":{"y:b":"1"}}');
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(problemText(result.warnings[0])).toMatch(/^Line 1, column \d+: /);
    }
    expect(json('<s:Envelope xmlns:s="urn:s"><s:Body/></s:Envelope>')).toBe(
      '{"s:Envelope":{"@xmlns:s":"urn:s","s:Body":null}}',
    );
  });

  it('writes with the indent chosen', () => {
    const xml = '<a><b>1</b></a>';
    expect(json(xml, { indent: '2' })).toBe('{\n  "a": {\n    "b": "1"\n  }\n}');
    expect(json(xml, { indent: '4' })).toBe('{\n    "a": {\n        "b": "1"\n    }\n}');
    expect(json(xml, { indent: 'tab' })).toBe('{\n\t"a": {\n\t\t"b": "1"\n\t}\n}');
    expect(json(xml)).toBe('{"a":{"b":"1"}}');
  });

  it('reports the root and what was left out', () => {
    expect(convertXmlToJson('<?xml version="1.0"?><!-- c --><?pi x?><a><!-- d -->t</a>', OPTIONS)).toEqual({
      kind: 'ok',
      json: '{"a":"t"}',
      root: 'a',
      comments: 2,
      processingInstructions: 1,
      warnings: [],
    });
  });

  it('keeps numbers and booleans as strings unless asked', () => {
    const xml = '<a n="7"><b>12345678901234567890123</b><c>true</c><d>1.5e3</d><e>007</e><f>1,5</f></a>';
    expect(json(xml)).toBe(
      '{"a":{"@n":"7","b":"12345678901234567890123","c":"true","d":"1.5e3","e":"007","f":"1,5"}}',
    );
    expect(json(xml, { types: true })).toBe(
      '{"a":{"@n":7,"b":12345678901234567890123,"c":true,"d":1.5e3,"e":"007","f":"1,5"}}',
    );
  });

  it('gathers repeated elements into an array, or makes every child an array', () => {
    const xml = '<a><b>1</b><c>x</c><b>2</b></a>';
    expect(json(xml)).toBe('{"a":{"b":["1","2"],"c":"x"}}');
    expect(json(xml, { alwaysArrays: true })).toBe('{"a":{"b":["1","2"],"c":["x"]}}');
  });

  it('maps attributes, empty elements and mixed content', () => {
    expect(json('<a id="1"><b/><c></c><d k="v">text</d></a>')).toBe(
      '{"a":{"@id":"1","b":null,"c":"","d":{"@k":"v","#text":"text"}}}',
    );
    expect(json('<p>Hello <b>you</b> there</p>')).toBe('{"p":{"#text":"Hello  there","b":"you"}}');
  });

  it('joins CDATA with the text around it', () => {
    expect(json('<a>x <![CDATA[<y> & z]]> w</a>')).toBe('{"a":"x <y> & z w"}');
    expect(json('<a><![CDATA[5]]></a>', { types: true })).toBe('{"a":5}');
  });

  it('decodes entities and character references', () => {
    expect(json('<a b="&lt;&amp;&#x41;">&quot;&#233;&apos;</a>')).toBe('{"a":{"@b":"<&A","#text":"\\"\u00e9\'"}}');
  });
});

describe('XML to JSON to XML to JSON', () => {
  const samples = [
    '<a id="1"><b>1</b><b>2</b><c/><d></d><e k="v">t</e></a>',
    '<catalog><book id="b1"><title>XML &amp; JSON</title><price>12.50</price></book></catalog>',
    '<s:Envelope xmlns:s="urn:s"><s:Body><m>x</m></s:Body></s:Envelope>',
    '<a><![CDATA[<raw>]]></a>',
    '<a><b><c>true</c></b><b><c>3</c></b></a>',
  ];

  it.each(samples)('gives the same JSON the second time: %s', (xml) => {
    for (const types of [false, true]) {
      for (const alwaysArrays of [false, true]) {
        expect(twice(xml, { types, alwaysArrays })).toBe(json(xml, { types, alwaysArrays }));
      }
    }
  });
});

describe('leftOutNote', () => {
  it('says nothing when nothing was left out', () => {
    expect(leftOutNote(0, 0)).toBeNull();
  });

  it('counts comments and processing instructions', () => {
    expect(leftOutNote(1, 0)).toBe('1 comment was left out: JSON has no place for it.');
    expect(leftOutNote(0, 2)).toBe('2 processing instructions were left out: JSON has no place for them.');
    expect(leftOutNote(1200, 1)).toBe(
      '1,200 comments and 1 processing instruction were left out: JSON has no place for them.',
    );
  });
});
