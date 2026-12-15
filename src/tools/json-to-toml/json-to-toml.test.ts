import { convertJsonToToml, describeNote } from './json-to-toml';

describe('convertJsonToToml', () => {
  it('does nothing with empty input', () => {
    expect(convertJsonToToml('  \n', {})).toEqual({ kind: 'empty' });
  });

  it('gives the JSON parser message with its location', () => {
    expect(convertJsonToToml('{"a": 1,\n "b" 2}', {})).toEqual({
      kind: 'error',
      message: 'Line 2, column 6: Expected a colon after the key, not "2".',
    });
  });

  it('refuses JSON that is not an object', () => {
    expect(convertJsonToToml('[1, 2]', {})).toEqual({
      kind: 'error',
      message:
        'A TOML document is a table of keys and values, so the JSON must be an object ({ ... }) at the top, not an array.',
    });
  });

  it('writes the TOML with the options given, and its notes', () => {
    const json = '{"name": "app", "id": 12345678901234567890, "gone": null, "point": {"x": 1}, "text": "a\\nb"}';
    expect(convertJsonToToml(json, {})).toEqual({
      kind: 'ok',
      toml: 'name = "app"\nid = "12345678901234567890"\ntext = """\na\nb"""\n\n[point]\nx = 1\n',
      notes: ['big-number', 'null'],
    });
    expect(convertJsonToToml(json, { inlineSmallTables: true, multilineStrings: false })).toEqual({
      kind: 'ok',
      toml: 'name = "app"\nid = "12345678901234567890"\npoint = { x = 1 }\ntext = "a\\nb"\n',
      notes: ['big-number', 'null'],
    });
  });

  it('describes each note', () => {
    expect(describeNote('null')).toMatch(/null were left out/);
    expect(describeNote('big-number')).toMatch(/written as strings/);
  });
});
