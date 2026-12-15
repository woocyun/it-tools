import { convertJsonToToml } from '../json-to-toml/json-to-toml';
import { convertTomlToJson, describeNote } from './toml-to-json';

const minified = { indent: null } as const;

/** Exercises most of TOML 1.0, with keys that look like integers to show their order is kept. */
const SAMPLE = `# A sample
title = "TOML \\"example\\""
2 = "two"
1 = "one"
big = 9223372036854775807
small = -9223372036854775808
float = 1.0
exp = 6.626e-34
hex = 0xDEAD_BEEF
infinite = -inf
missing = nan
when = 1979-05-27T07:32:00-08:00
day = 1979-05-27
alarm = 07:32:00
local = 1979-05-27 07:32:00.999999
text = """
Roses are red
Violets are \\
  blue"""
raw = '''C:\\path\\'''
mixed = [ 1, "a", [2.5, true], { 9 = 1, 8 = 2 } ]
point = { y = 2, x = 1 }

[server."alpha beta"]
ip = "10.0.0.1"

[[products]]
name = "Hammer"
sku = 738594937

[[products]]

[[products]]
name = "Nail"
color = "gray"

[products.size]
3 = "small"
`;

describe('convertTomlToJson', () => {
  it('prints with the chosen indent', () => {
    expect(convertTomlToJson('a = 1\nb = ["x"]\n', { indent: '2' })).toEqual({
      kind: 'ok',
      json: '{\n  "a": 1,\n  "b": [\n    "x"\n  ]\n}',
      notes: [],
    });
    const four = convertTomlToJson('a = 1', { indent: '4' });
    expect(four.kind === 'ok' && four.json).toBe('{\n    "a": 1\n}');
    const tab = convertTomlToJson('a = 1', { indent: 'tab' });
    expect(tab.kind === 'ok' && tab.json).toBe('{\n\t"a": 1\n}');
  });

  it('converts a whole document, keeping the order of keys, every digit and dates as written', () => {
    expect(convertTomlToJson(SAMPLE, minified)).toEqual({
      kind: 'ok',
      json:
        '{"title":"TOML \\"example\\"","2":"two","1":"one","big":9223372036854775807,"small":-9223372036854775808,' +
        '"float":1.0,"exp":6.626e-34,"hex":3735928559,"infinite":"-inf","missing":"nan",' +
        '"when":"1979-05-27T07:32:00-08:00","day":"1979-05-27","alarm":"07:32:00","local":"1979-05-27 07:32:00.999999",' +
        '"text":"Roses are red\\nViolets are blue","raw":"C:\\\\path\\\\","mixed":[1,"a",[2.5,true],{"9":1,"8":2}],' +
        '"point":{"y":2,"x":1},"server":{"alpha beta":{"ip":"10.0.0.1"}},' +
        '"products":[{"name":"Hammer","sku":738594937},{},{"name":"Nail","color":"gray","size":{"3":"small"}}]}',
      notes: ['not-finite', 'date'],
    });
  });

  it('reads back the same JSON after a trip through JSON to TOML', () => {
    const first = convertTomlToJson(SAMPLE, minified);
    if (first.kind !== 'ok') throw new Error('Expected JSON');
    const toml = convertJsonToToml(first.json, { inlineSmallTables: false, multilineStrings: true });
    if (toml.kind !== 'ok') throw new Error('Expected TOML');
    expect(convertTomlToJson(toml.toml, minified)).toEqual({ kind: 'ok', json: first.json, notes: [] });
  });

  it('is empty for whitespace and an empty object for comments only', () => {
    expect(convertTomlToJson(' \n', minified)).toEqual({ kind: 'empty' });
    expect(convertTomlToJson('# nothing\n', minified)).toEqual({ kind: 'ok', json: '{}', notes: [] });
  });

  it('reports a TOML error with its line and column', () => {
    const result = convertTomlToJson('a = 1\na = 2\n', minified);
    expect(result.kind === 'error' && result.message).toMatch(/^Line 2, column \d+: \S/);
    expect(convertTomlToJson('a = [1, 2\n', minified).kind).toBe('error');
  });
});

describe('describeNote', () => {
  it('explains each note', () => {
    expect(describeNote('date')).toMatch(/as they appear in the TOML/);
    expect(describeNote('not-finite')).toMatch(/"inf"/);
  });
});
