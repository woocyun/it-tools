import { convertJsonToXml, renamedNote } from './json-to-xml';

const OPTIONS = { rootName: 'root', indent: '2', declaration: true } as const;

describe('convertJsonToXml', () => {
  it('does nothing with empty input', () => {
    expect(convertJsonToXml('  \n', OPTIONS)).toEqual({ kind: 'empty' });
  });

  it('gives the JSON parser message with its location', () => {
    expect(convertJsonToXml('{"a": 1,\n "b" 2}', OPTIONS)).toEqual({
      kind: 'error',
      message: 'Line 2, column 6: Expected a colon after the key, not "2".',
    });
  });

  it('gives the mapping message for values it cannot map', () => {
    expect(convertJsonToXml('{"a": {"@b": {}}}', OPTIONS)).toEqual({
      kind: 'error',
      message: 'a.@b: An attribute can only hold a string, number, true or false, not an object.',
    });
  });

  it('writes the XML with the options given', () => {
    expect(convertJsonToXml('[{"id": 12345678901234567890}]', OPTIONS)).toEqual({
      kind: 'ok',
      xml: '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <item>\n    <id>12345678901234567890</id>\n  </item>\n</root>',
      root: 'root',
      wrapped: true,
      renamed: [],
    });
    expect(convertJsonToXml('{"a": {"b c": 1}}', { rootName: 'x', indent: null, declaration: false })).toEqual({
      kind: 'ok',
      xml: '<a><b_c>1</b_c></a>',
      root: 'a',
      wrapped: false,
      renamed: [{ key: 'b c', name: 'b_c' }],
    });
  });
});

describe('renamedNote', () => {
  it('lists the first few renamed keys', () => {
    expect(renamedNote([])).toBeNull();
    expect(renamedNote([{ key: '1', name: '_1' }])).toBe(
      'A key is not a valid XML name, so it is written with _ in place of other characters: "1" as <_1>.',
    );
    const many = ['a b', 'c d', 'e f', 'g h', 'i j'].map((key) => ({ key, name: key.replace(' ', '_') }));
    expect(renamedNote(many)).toBe(
      '5 keys are not valid XML names, so they are written with _ in place of other characters: ' +
        '"a b" as <a_b>, "c d" as <c_d>, "e f" as <e_f> and 2 more.',
    );
  });
});
