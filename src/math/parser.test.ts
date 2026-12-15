import { MathError, parseExpression, parseStatement, tokenize } from './parser';

describe('tokenize', () => {
  it('drops separators and reads ** as ^', () => {
    const tokens = tokenize('1_000 ** 2');
    expect(tokens.map((token) => (token.type === 'number' ? token.text : token.type === 'symbol' ? token.symbol : token.type))).toEqual([
      '1000',
      '^',
      '2',
      'end',
    ]);
  });

  it('keeps positions', () => {
    expect(tokenize('  sqrt(2)').map((token) => token.position)).toEqual([2, 6, 7, 8, 9]);
  });
});

describe('parseExpression', () => {
  it('builds the tree with the right grouping', () => {
    expect(parseExpression('-2^2')).toMatchObject({
      type: 'negate',
      operand: { type: 'binary', operator: '^', left: { text: '2' }, right: { text: '2' } },
    });
    expect(parseExpression('2^3^2')).toMatchObject({
      type: 'binary',
      operator: '^',
      right: { type: 'binary', operator: '^' },
    });
    expect(parseExpression('1-2-3')).toMatchObject({ type: 'binary', operator: '-', left: { type: 'binary' }, right: { text: '3' } });
    expect(parseExpression('max(1, 2 + 3)')).toMatchObject({ type: 'call', name: 'max', args: [{}, { type: 'binary' }] });
  });

  it('refuses assignments', () => {
    expect(() => parseExpression('x = 2')).toThrow(MathError);
  });

  it('stays fast on deep nesting', () => {
    const text = `${'('.repeat(500)}1${')'.repeat(500)}`;
    expect(parseExpression(text)).toMatchObject({ type: 'number', text: '1' });
  });
});

describe('parseStatement', () => {
  it('reads assignments', () => {
    expect(parseStatement('rate = 0.5 * 2')).toMatchObject({ type: 'assign', name: 'rate', position: 0, value: { type: 'binary' } });
    expect(() => parseStatement('rate == 2')).toThrow(/Expected a number/);
  });
});
