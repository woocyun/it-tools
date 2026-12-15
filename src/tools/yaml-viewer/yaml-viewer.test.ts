import { formatIssue, viewYaml } from './yaml-viewer';

const options = { version: '1.2', indent: 2, expandFlow: false } as const;

describe('viewYaml', () => {
  it('is empty for blank text or only comments', () => {
    expect(viewYaml('', options)).toEqual({ state: 'empty', warnings: [] });
    expect(viewYaml('  \n# note\n', options).state).toBe('empty');
  });

  it('reformats every document with the chosen indent', () => {
    const view = viewYaml('a:\n   b: 1\n---\n- x\n', { ...options, indent: 4 });
    expect(view.state).toBe('ok');
    if (view.state !== 'ok') return;
    expect(view.documents).toHaveLength(2);
    expect(view.output).toBe('a:\n    b: 1\n---\n- x\n');
  });

  it('keeps large integers and long floats as written', () => {
    const view = viewYaml('id: 123456789012345678901234567890\npi: 3.14159265358979323846\n', options);
    expect(view.state === 'ok' && view.output).toBe('id: 123456789012345678901234567890\npi: 3.14159265358979323846\n');
  });

  it('expands flow collections when asked', () => {
    const view = viewYaml('a: [1, {b: 2}]\n', { ...options, expandFlow: true });
    expect(view.state === 'ok' && view.output).toBe('a:\n  - 1\n  - b: 2\n');
  });

  it('gives an error with its line and column', () => {
    const view = viewYaml('a: 1\nb: [\n', options);
    expect(view.state).toBe('error');
    if (view.state === 'error') expect(formatIssue(view.error)).toMatch(/^Line 3, column 1: /);
  });

  it('keeps warnings with the output', () => {
    const view = viewYaml('a: 1\na: 2\n', options);
    expect(view.state === 'ok' && view.warnings.map(formatIssue)).toEqual([
      'Line 2, column 1: This key is repeated. The last value is used.',
    ]);
  });
});
