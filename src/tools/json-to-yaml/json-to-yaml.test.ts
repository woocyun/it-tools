import { convertJsonToYaml } from './json-to-yaml';

describe('convertJsonToYaml', () => {
  it('does nothing with empty input', () => {
    expect(convertJsonToYaml('  \n', {})).toEqual({ kind: 'empty' });
  });

  it('gives the JSON parser message with its location', () => {
    expect(convertJsonToYaml('{"a": 1,\n "b" 2}', {})).toEqual({
      kind: 'error',
      message: 'Line 2, column 6: Expected a colon after the key, not "2".',
    });
  });

  it('refuses nesting too deep to print', () => {
    const result = convertJsonToYaml('['.repeat(600) + ']'.repeat(600), {});
    expect(result).toEqual({ kind: 'error', message: expect.stringMatching(/nested more than 500 levels/) });
  });

  it('writes the YAML with the options given', () => {
    const json = '{"name": "app", "on": "yes", "ports": [80, 443], "id": 12345678901234567890}';
    expect(convertJsonToYaml(json, {})).toEqual({
      kind: 'ok',
      yaml: 'name: app\n"on": "yes"\nports:\n  - 80\n  - 443\nid: 12345678901234567890\n',
    });
    expect(convertJsonToYaml(json, { indent: 4, shortFlow: true, quoteYaml11: false })).toEqual({
      kind: 'ok',
      yaml: 'name: app\non: yes\nports: [ 80, 443 ]\nid: 12345678901234567890\n',
    });
  });
});
