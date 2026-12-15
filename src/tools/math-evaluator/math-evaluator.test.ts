import { evaluateLines } from '@/math/evaluate';

import { addToHistory, describeResult, HISTORY_LIMIT, insertAt } from './math-evaluator';

describe('addToHistory', () => {
  it('puts the newest first, without duplicates, up to the limit', () => {
    let history = addToHistory([], { expression: '1 + 1', result: '2' });
    history = addToHistory(history, { expression: '2 * 3', result: '6' });
    history = addToHistory(history, { expression: '1 + 1', result: '2' });
    expect(history.map((entry) => entry.expression)).toEqual(['1 + 1', '2 * 3']);
    for (let i = 0; i < 10; i += 1) history = addToHistory(history, { expression: `${i}`, result: `${i}` });
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history[0].expression).toBe('9');
  });
});

describe('describeResult', () => {
  it('describes each outcome', () => {
    expect(describeResult(evaluateLines(''), false)).toEqual({ kind: 'none' });
    expect(describeResult(evaluateLines('2 +'), false)).toEqual({
      kind: 'incomplete',
      message: 'Incomplete. Column 4: Expected a number, a name or (.',
    });
    expect(describeResult(evaluateLines('x = 1\n1 / 0'), true)).toEqual({
      kind: 'error',
      message: 'Line 2, column 3: Division by zero.',
    });
    expect(describeResult(evaluateLines('0.1 + 0.2'), false)).toEqual({
      kind: 'value',
      label: 'Result',
      shown: '0.3',
      full: '0.3',
      rounded: false,
    });
    expect(describeResult(evaluateLines('x = 1 / 3'), false)).toMatchObject({ label: 'x', shown: '0.333333333333333', rounded: true });
  });
});

describe('insertAt', () => {
  it('replaces the selection and moves the cursor after the insert', () => {
    expect(insertAt('12', { start: 1, end: 1 }, '+')).toEqual({ value: '1+2', cursor: 2 });
    expect(insertAt('1xx2', { start: 1, end: 3 }, '*')).toEqual({ value: '1*2', cursor: 2 });
    expect(insertAt('1', { start: 9, end: 9 }, '!')).toEqual({ value: '1!', cursor: 2 });
  });
});
