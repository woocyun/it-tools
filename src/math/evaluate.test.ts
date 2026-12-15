import { type AngleUnit, evaluateExpression, evaluateLines, FACTORIAL_LIMIT, FUNCTIONS } from './evaluate';
import { MathError } from './parser';
import { formatValue } from './value';

/** The value as shown. */
function show(text: string, angle: AngleUnit = 'radians'): string {
  return formatValue(evaluateExpression(text, { angle })).shown;
}

/** The value as copied. */
function full(text: string, angle: AngleUnit = 'radians'): string {
  return formatValue(evaluateExpression(text, { angle })).full;
}

function failure(text: string, angle: AngleUnit = 'radians'): { message: string; column: number; incomplete: boolean } {
  try {
    evaluateExpression(text, { angle });
  } catch (error) {
    if (!(error instanceof MathError)) throw error;
    return { message: error.message, column: error.position + 1, incomplete: error.incomplete };
  }
  throw new Error(`"${text}" did not fail`);
}

function expectError(text: string, column: number, message: RegExp, angle: AngleUnit = 'radians') {
  const result = failure(text, angle);
  expect(result.incomplete).toBe(false);
  expect(result.column).toBe(column);
  expect(result.message).toMatch(message);
}

function expectIncomplete(text: string) {
  expect(failure(text).incomplete).toBe(true);
}

describe('numbers', () => {
  it('reads integers, decimals and scientific notation', () => {
    expect(show('42')).toBe('42');
    expect(show('3.25')).toBe('3.25');
    expect(show('.5')).toBe('0.5');
    expect(show('5.')).toBe('5');
    expect(show('1.5e3')).toBe('1500');
    expect(show('1.5E-3')).toBe('0.0015');
    expect(show('2e+2')).toBe('200');
    expect(show('007')).toBe('7');
  });

  it('allows _ between digits as a thousands separator', () => {
    expect(show('1_000_000')).toBe('1000000');
    expect(show('0.000_1')).toBe('0.0001');
    expectError('1__0', 2, /between two digits/);
    expectError('1_ + 2', 2, /between two digits/);
    expectIncomplete('1_');
  });

  it('accepts typographic operators', () => {
    expect(show('6 \u00d7 7')).toBe('42');
    expect(show('8 \u00f7 2')).toBe('4');
    expect(show('5 \u2212 3')).toBe('2');
    expect(show('5 \u2014 3')).toBe('8');
    expectError('2\u03c0', 2, /Missing an operator/);
    expect(show('\u03c0')).toBe('3.14159265358979');
  });
});

describe('precedence and associativity', () => {
  it.each([
    ['1 + 2 * 3', '7'],
    ['(1 + 2) * 3', '9'],
    ['10 - 4 - 3', '3'],
    ['100 / 10 / 5', '2'],
    ['2 * 3 % 4', '2'],
    ['7 % 3 * 2', '2'],
    ['2 ^ 3 ^ 2', '512'],
    ['2 ** 3 ** 2', '512'],
    ['(2 ^ 3) ^ 2', '64'],
    ['-2 ^ 2', '-4'],
    ['(-2) ^ 2', '4'],
    ['2 ^ -1', '0.5'],
    ['2 ^ -2 ^ 2', '0.0625'],
    ['--3', '3'],
    ['+-+3', '-3'],
    ['3!', '6'],
    ['-3!', '-6'],
    ['2 ^ 3!', '64'],
    ['3!!', '720'],
    ['2 * -3', '-6'],
    ['1 - -1', '2'],
    ['((((1))))', '1'],
  ])('%s = %s', (text, expected) => {
    expect(show(text)).toBe(expected);
  });

  it('takes % as the remainder, with the sign of the left side', () => {
    expect(show('7 % 3')).toBe('1');
    expect(show('-7 % 3')).toBe('-1');
    expect(show('7 % -3')).toBe('1');
    expect(show('5.5 % 2')).toBe('1.5');
  });
});

describe('constants', () => {
  it('knows pi, e and tau', () => {
    expect(full('pi')).toBe(String(Math.PI));
    expect(full('e')).toBe(String(Math.E));
    expect(full('tau')).toBe(String(2 * Math.PI));
    expect(show('tau / pi')).toBe('2');
  });
});

describe('functions', () => {
  it.each([
    ['sqrt(16)', '4'],
    ['sqrt(2.25)', '1.5'],
    ['sqrt(2)', '1.4142135623731'],
    ['cbrt(27)', '3'],
    ['cbrt(-8)', '-2'],
    ['abs(-3.5)', '3.5'],
    ['abs(4)', '4'],
    ['round(2.5)', '3'],
    ['round(-2.5)', '-3'],
    ['round(2.4)', '2'],
    ['round(3.14159, 2)', '3.14'],
    ['round(1234, -2)', '1200'],
    ['round(pi, 4)', '3.1416'],
    ['floor(2.7)', '2'],
    ['floor(-2.2)', '-3'],
    ['ceil(2.2)', '3'],
    ['ceil(-2.7)', '-2'],
    ['floor(pi)', '3'],
    ['min(3, 1, 2)', '1'],
    ['max(3, 1, 2)', '3'],
    ['min(5)', '5'],
    ['max(0.1 + 0.2, 0.3)', '0.3'],
    ['exp(0)', '1'],
    ['exp(1)', '2.71828182845905'],
    ['ln(e)', '1'],
    ['ln(1)', '0'],
    ['log(1000)', '3'],
    ['log(0.01)', '-2'],
    ['log(2)', '0.301029995663981'],
    ['log2(8)', '3'],
    ['log2(0.5)', '-1'],
  ])('%s = %s', (text, expected) => {
    expect(show(text)).toBe(expected);
  });

  it('has a test above for every function', () => {
    const tested = ['sqrt', 'cbrt', 'abs', 'round', 'floor', 'ceil', 'min', 'max', 'exp', 'ln', 'log', 'log2'];
    const trig = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan'];
    expect(Object.keys(FUNCTIONS).sort()).toEqual([...tested, ...trig].sort());
  });
});

describe('trigonometry', () => {
  it('works in radians by default', () => {
    expect(show('sin(pi / 2)')).toBe('1');
    expect(show('sin(pi)')).toBe('0');
    expect(show('cos(pi)')).toBe('-1');
    expect(show('cos(pi / 2)')).toBe('0');
    expect(show('tan(pi / 4)')).toBe('1');
    expect(show('tan(pi)')).toBe('0');
    expect(show('sin(1)')).toBe('0.841470984807897');
    expect(show('sin(1e-20)')).toBe('1e-20');
    expect(show('asin(1)')).toBe('1.5707963267949');
    expect(show('acos(-1)')).toBe('3.14159265358979');
    expect(show('atan(1) * 4')).toBe('3.14159265358979');
  });

  it('works in degrees', () => {
    expect(show('sin(30)', 'degrees')).toBe('0.5');
    expect(full('sin(30)', 'degrees')).toBe('0.5');
    expect(show('sin(90)', 'degrees')).toBe('1');
    expect(show('sin(180)', 'degrees')).toBe('0');
    expect(show('sin(-90)', 'degrees')).toBe('-1');
    expect(show('sin(390)', 'degrees')).toBe('0.5');
    expect(show('cos(60)', 'degrees')).toBe('0.5');
    expect(show('cos(90)', 'degrees')).toBe('0');
    expect(show('cos(180)', 'degrees')).toBe('-1');
    expect(show('tan(45)', 'degrees')).toBe('1');
    expect(show('tan(135)', 'degrees')).toBe('-1');
    expect(show('tan(180)', 'degrees')).toBe('0');
    expect(show('sin(45)', 'degrees')).toBe('0.707106781186548');
    expect(show('cos(135)', 'degrees')).toBe('-0.707106781186548');
    expect(show('sin(-45)', 'degrees')).toBe('-0.707106781186548');
    expect(show('sin(0.5)', 'degrees')).toBe('0.00872653549837393');
    expect(show('asin(0.5)', 'degrees')).toBe('30');
    expect(full('asin(0.5)', 'degrees')).toBe('30');
    expect(show('acos(0)', 'degrees')).toBe('90');
    expect(show('atan(1)', 'degrees')).toBe('45');
    expect(show('acos(0.3)', 'degrees')).toBe('72.5423968762779');
  });

  it('gives different answers in the two units', () => {
    expect(show('sin(90)', 'radians')).toBe('0.893996663600558');
    expect(show('sin(90)', 'degrees')).toBe('1');
  });

  it('rejects tan where it is undefined', () => {
    expectError('tan(90)', 1, /undefined at 90 degrees/, 'degrees');
    expectError('tan(-90)', 1, /undefined at 270 degrees/, 'degrees');
    expectError('tan(pi / 2)', 1, /undefined/);
  });
});

describe('float noise', () => {
  it('keeps + - * / exact for decimals', () => {
    expect(full('0.1 + 0.2')).toBe('0.3');
    expect(full('0.3 - 0.1')).toBe('0.2');
    expect(full('1.1 * 1.1')).toBe('1.21');
    expect(full('1.1 ^ 2')).toBe('1.21');
    expect(full('0.3 / 0.1')).toBe('3');
    expect(full('1 / 8')).toBe('0.125');
    expect(full('0.7 % 0.2')).toBe('0.1');
    expect(full('0.1 * 3')).toBe('0.3');
  });

  it('falls back to floats when there is no finite decimal, and rounds them for display only', () => {
    expect(show('1 / 3')).toBe('0.333333333333333');
    expect(full('1 / 3')).toBe(String(1 / 3));
    expect(show('1 / 3 * 3')).toBe('1');
    expect(show('sqrt(2) ^ 2')).toBe('2');
    expect(full('sqrt(2) ^ 2')).toBe('2.0000000000000004');
    expect(show('sqrt(0.01) + 0.2')).toBe('0.3');
  });
});

describe('very large and very small numbers', () => {
  it('keeps exact values beyond the range of a float', () => {
    expect(show('1e300 * 1e300')).toBe('1e600');
    expect(show('2 ^ 100')).toBe('1267650600228229401496703205376');
    expect(show('2 ^ 200')).toBe('1.60693804425899e60');
    expect(full('2 ^ 200')).toBe((2n ** 200n).toString());
    expect(show('1e-30')).toBe('1e-30');
    expect(full('1.5e-30')).toBe('1.5e-30');
    expect(show('0.000001')).toBe('0.000001');
    expect(show('0.0000001')).toBe('1e-7');
    expect(show('123456789012345678901')).toBe('123456789012345678901');
    expect(show('1e21')).toBe('1000000000000000000000');
    expect(show('1.5e21')).toBe('1500000000000000000000');
    expect(show('1.5e21 + 0.5')).toBe('1.5e21');
    expect(show('2 ^ -10')).toBe('0.0009765625');
  });

  it('rejects results too large for a float', () => {
    expectError('1e400 ^ 3 * sqrt(2)', 7, /too large/);
    expectError('exp(1000)', 1, /too large/);
    expectError('1e99999', 1, /too large/);
    expectError('10 ^ 5000', 4, /too large/);
  });

  it('lets tiny floats reach zero', () => {
    expect(show('1e-99999')).toBe('0');
    expect(show('exp(-1000)')).toBe('0');
  });
});

describe('factorial', () => {
  it('is exact up to its limit', () => {
    expect(show('0!')).toBe('1');
    expect(show('1!')).toBe('1');
    expect(show('5!')).toBe('120');
    expect(show('20!')).toBe('2432902008176640000');
    expect(show('25!')).toBe('15511210043330985984000000');
    expect(full('170!')).toHaveLength(307);
    expect(show('170!')).toBe('7.257415615308e306');
    expect(show('sqrt(16)!')).toBe('24');
  });

  it('rejects what it cannot do', () => {
    expect(FACTORIAL_LIMIT).toBe(170);
    expectError('171!', 4, /limited to 170!/);
    expectError('(-1)!', 5, /whole number/);
    expectError('2.5!', 4, /whole number/);
  });
});

describe('errors', () => {
  it('reports the position', () => {
    expectError('1 + 2)', 6, /no matching \(/);
    expectError('2 3', 3, /Missing an operator/);
    expectError('2x', 2, /Missing an operator/);
    expectError('2e5x', 4, /Missing an operator/);
  });

  it('names unknown names and functions', () => {
    expectError('foo + 1', 1, /Unknown name foo/);
    expectError('1 + foo(2)', 5, /Unknown function foo/);
    expectError('sqrt + 1', 1, /sqrt is a function/);
  });

  it('checks argument counts', () => {
    expectError('sqrt(1, 2)', 1, /sqrt takes 1 argument, not 2/);
    expectError('sqrt()', 1, /not 0/);
    expectError('round(1, 2, 3)', 1, /1 or 2 arguments/);
    expectError('max()', 1, /at least 1 argument/);
    expectError('round(1, 0.5)', 1, /whole number of places/);
  });

  it('rejects division by zero', () => {
    expectError('1 / 0', 3, /Division by zero/);
    expectError('1 / (2 - 2)', 3, /Division by zero/);
    expectError('5 % 0', 3, /Division by zero/);
    expectError('0 ^ -1', 3, /Division by zero/);
    expectError('1 / sin(pi)', 3, /Division by zero/);
  });

  it('rejects domain errors', () => {
    expectError('sqrt(-1)', 1, /not negative/);
    expectError('ln(0)', 1, /above 0/);
    expectError('log(-5)', 1, /above 0/);
    expectError('log2(0)', 1, /above 0/);
    expectError('asin(2)', 1, /from -1 to 1/);
    expectError('acos(-1.5)', 1, /from -1 to 1/);
    expectError('(-8) ^ (1/3)', 6, /fractional power/);
  });

  it('rejects stray characters and commas', () => {
    expectError('2 # 3', 3, /"#" is not part/);
    expectError('(1, 2)', 3, /comma/);
    expectError('1, 2', 2, /comma/);
    expectError('1.2.3', 4, /one decimal point/);
    expectError('. + 1', 1, /decimal point/);
    expectError('* 2', 1, /Expected a number/);
    expectError('max(1,)', 7, /before this \)/);
    expectError('()', 2, /before this \)/);
  });

  it('treats unfinished input as incomplete', () => {
    for (const text of ['', '2 +', '2 *', '-', '(1 + 2', 'sqrt(', 'max(1,', '2 ^', 'sq', 'sqrt', 'p', 'ta', '1e', '1e-', '.', 'round(2', '((']) {
      expectIncomplete(text);
    }
    expect(failure('(1 + 2').column).toBe(1);
  });
});

describe('evaluateLines', () => {
  it('gives the value of the last line', () => {
    const result = evaluateLines('1 + 1\n\n2 * 3\n');
    expect(result.kind).toBe('value');
    if (result.kind === 'value') {
      expect(formatValue(result.value).shown).toBe('6');
      expect(result.name).toBeNull();
    }
    expect(evaluateLines('  \n ').kind).toBe('empty');
  });

  it('lets lines give names values', () => {
    const result = evaluateLines('x = 3\ny = x * 2\ny + x');
    expect(result.kind).toBe('value');
    if (result.kind !== 'value') return;
    expect(formatValue(result.value).shown).toBe('9');
    expect(result.variables.map(([name, value]) => `${name}=${formatValue(value).shown}`)).toEqual(['x=3', 'y=6']);

    const assignment = evaluateLines('rate = 0.2');
    expect(assignment.kind === 'value' && assignment.name).toBe('rate');

    const again = evaluateLines('x = 1\nx = x + 1\nx');
    expect(again.kind === 'value' && formatValue(again.value).shown).toBe('2');
  });

  it('uses the angle unit', () => {
    const result = evaluateLines('sin(30)', { angle: 'degrees' });
    expect(result.kind === 'value' && formatValue(result.value).shown).toBe('0.5');
  });

  it('reports lines and columns', () => {
    expect(evaluateLines('x = 3\nx +* 2')).toEqual({ kind: 'error', line: 2, column: 4, message: expect.stringMatching(/Expected/) });
    expect(evaluateLines('x = 3\ny + 1')).toMatchObject({ kind: 'error', line: 2, column: 1 });
    expect(evaluateLines('x = 3\nx +')).toMatchObject({ kind: 'incomplete', line: 2 });
    expect(evaluateLines('pi = 3')).toMatchObject({ kind: 'error', line: 1, column: 1, message: expect.stringMatching(/built in/) });
    expect(evaluateLines('sqrt = 3')).toMatchObject({ kind: 'error', message: expect.stringMatching(/built in/) });
    expect(evaluateLines('2 = 3')).toMatchObject({ kind: 'error', column: 3 });
  });

  it('reads a name being typed as incomplete only when it could become a known name', () => {
    expect(evaluateLines('total = 3\ntot')).toMatchObject({ kind: 'incomplete' });
    expect(evaluateLines('total = 3\nzzz')).toMatchObject({ kind: 'error' });
    expect(evaluateLines('tot + 1')).toMatchObject({ kind: 'error' });
  });
});
