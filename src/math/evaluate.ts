import { abs, type Decimal, powerOfTen } from '@/decimal/decimal';

import { MathError, type Node, parseExpression, parseStatement } from './parser';
import {
  addDecimal,
  compareDecimal,
  divideDecimal,
  exact,
  exactInteger,
  exactSquareRoot,
  float,
  floatToDecimal,
  isWhole,
  MAX_EXACT_DIGITS,
  multiplyDecimal,
  normalize,
  parseLiteral,
  remainderDecimal,
  roundDecimal,
  settle,
  subtractDecimal,
  toNumber,
  type MathValue,
} from './value';

export type AngleUnit = 'radians' | 'degrees';

export type EvaluateOptions = {
  /** The unit of angles given to sin, cos and tan, and returned by asin, acos and atan. Radians by default. */
  angle?: AngleUnit;
  /** Names given a value earlier, as with `x = 3`. */
  variables?: ReadonlyMap<string, MathValue>;
};

/** The largest whole number whose factorial a float can hold. */
export const FACTORIAL_LIMIT = 170;

export const CONSTANTS: Readonly<Record<string, MathValue>> = {
  pi: { kind: 'float', value: Math.PI },
  e: { kind: 'float', value: Math.E },
  tau: { kind: 'float', value: 2 * Math.PI },
};

type Context = {
  angle: AngleUnit;
  variables: ReadonlyMap<string, MathValue>;
  /** Where the typed text ends, so that a name still being typed can be told apart from a wrong one. */
  end: number;
};

type MathFunction = {
  /** How it is written in the help text, such as `round(x, places)`. */
  usage: string;
  min: number;
  max: number;
  apply: (args: MathValue[], context: Context, position: number) => MathValue;
};

const ZERO: Decimal = { digits: 0n, scale: 0 };

function finite(value: number, position: number): MathValue {
  if (Number.isNaN(value)) throw new MathError('The result is not a real number', position);
  if (!Number.isFinite(value)) throw new MathError('The result is too large', position);
  return float(value);
}

/** An exact result, or an error when it was too long to keep and too large for a float. */
function settled(value: Decimal, position: number): MathValue {
  const result = settle(value);
  return result.kind === 'float' ? finite(result.value, position) : result;
}

function isZero(value: MathValue): boolean {
  return value.kind === 'exact' ? value.value.digits === 0n : value.value === 0;
}

function isNegative(value: MathValue): boolean {
  return value.kind === 'exact' ? value.value.digits < 0n : value.value < 0;
}

/** The value as an exact whole number, or null when it is not one. */
function wholeNumber(value: MathValue): bigint | null {
  if (value.kind === 'exact') {
    return isWhole(value.value) ? value.value.digits / powerOfTen(value.value.scale) : null;
  }
  return Number.isInteger(value.value) ? BigInt(value.value) : null;
}

function compare(a: MathValue, b: MathValue): number {
  if (a.kind === 'exact' && b.kind === 'exact') return compareDecimal(a.value, b.value);
  return Math.sign(toNumber(a) - toNumber(b));
}

function negate(value: MathValue): MathValue {
  return value.kind === 'exact'
    ? exact({ digits: -value.value.digits, scale: value.value.scale })
    : float(-value.value);
}

function divide(a: MathValue, b: MathValue, position: number): MathValue {
  if (isZero(b)) throw new MathError('Division by zero', position);
  if (a.kind === 'exact' && b.kind === 'exact') {
    const quotient = divideDecimal(a.value, b.value);
    if (quotient) return settled(quotient, position);
  }
  return finite(toNumber(a) / toNumber(b), position);
}

function power(base: MathValue, exponent: MathValue, position: number): MathValue {
  const whole = wholeNumber(exponent);
  if (base.kind === 'exact' && whole !== null && exponent.kind === 'exact') {
    if (isZero(base) && whole < 0n) throw new MathError('Division by zero: 0 to a negative power', position);
    const size = abs(normalize(base.value).digits).toString().length + base.value.scale;
    const steps = abs(whole);
    if (steps === 0n) return exactInteger(1n);
    // Skips the exact power when its digits would run past the limit anyway.
    if (BigInt(size) * steps <= BigInt(MAX_EXACT_DIGITS) * 2n) {
      const { digits, scale } = normalize(base.value);
      const raised = settled({ digits: digits ** steps, scale: scale * Number(steps) }, position);
      if (whole > 0n) return raised;
      if (raised.kind === 'exact') return divide(exactInteger(1n), raised, position);
    }
  }
  const b = toNumber(base);
  const x = toNumber(exponent);
  if (b === 0 && x < 0) throw new MathError('Division by zero: 0 to a negative power', position);
  if (b < 0 && !Number.isInteger(x)) {
    throw new MathError('A negative number to a fractional power is not real; cbrt takes cube roots', position);
  }
  return finite(b ** x, position);
}

function arithmetic(operator: string, a: MathValue, b: MathValue, position: number): MathValue {
  switch (operator) {
    case '+':
    case '-':
    case '*':
      if (a.kind === 'exact' && b.kind === 'exact') {
        const combine = operator === '+' ? addDecimal : operator === '-' ? subtractDecimal : multiplyDecimal;
        return settled(combine(a.value, b.value), position);
      }
      return finite(
        operator === '+' ? toNumber(a) + toNumber(b) : operator === '-' ? toNumber(a) - toNumber(b) : toNumber(a) * toNumber(b),
        position,
      );
    case '/':
      return divide(a, b, position);
    case '%':
      if (isZero(b)) throw new MathError('Division by zero in %', position);
      if (a.kind === 'exact' && b.kind === 'exact') return settled(remainderDecimal(a.value, b.value), position);
      return finite(toNumber(a) % toNumber(b), position);
    default:
      return power(a, b, position);
  }
}

function factorial(value: MathValue, position: number): MathValue {
  const n = wholeNumber(value);
  if (n === null || n < 0n) throw new MathError('! needs a whole number that is not negative', position);
  if (n > BigInt(FACTORIAL_LIMIT)) {
    throw new MathError(`! is limited to ${FACTORIAL_LIMIT}!, the largest a float can hold`, position);
  }
  let result = 1n;
  for (let i = 2n; i <= n; i += 1n) result *= i;
  return exactInteger(result);
}

/** The angle in radians. */
function toRadians(value: MathValue, context: Context): number {
  return context.angle === 'degrees' ? (toNumber(value) * Math.PI) / 180 : toNumber(value);
}

/** A whole number of degrees from 0 to 359, or null when the angle is not a whole number of degrees. */
function wholeDegrees(value: MathValue, context: Context): number | null {
  if (context.angle !== 'degrees') return null;
  const whole = wholeNumber(value);
  if (whole === null) return null;
  return Number(((whole % 360n) + 360n) % 360n);
}

/** Sine and cosine at whole degrees where the answer is a short decimal, so that sin(30) is 0.5 and not 0.49999999999999994. */
const EXACT_SINES: Record<number, Decimal> = {
  0: ZERO,
  30: { digits: 5n, scale: 1 },
  90: { digits: 1n, scale: 0 },
  150: { digits: 5n, scale: 1 },
  180: ZERO,
  210: { digits: -5n, scale: 1 },
  270: { digits: -1n, scale: 0 },
  330: { digits: -5n, scale: 1 },
};

/**
 * A float sine or cosine. Near a multiple of pi the true value is smaller than the error already in the angle, so a
 * result that small is 0: sin(pi) is 0 and not 1.2246467991473532e-16.
 */
function snapToZero(result: number, radians: number): number {
  return Math.abs(result) <= 4 * Number.EPSILON * Math.abs(radians) ? 0 : result;
}

/**
 * Sine at whole degrees: exact where the answer is a short decimal, and the float nearest to plus or minus sqrt(1/2) at
 * the odd multiples of 45, which converting to radians would miss by one bit.
 */
function sineOfDegrees(degrees: number): MathValue | null {
  if (degrees in EXACT_SINES) return exact(EXACT_SINES[degrees]);
  if (degrees % 90 === 45) return { kind: 'float', value: degrees < 180 ? Math.SQRT1_2 : -Math.SQRT1_2 };
  return null;
}

function sine(value: MathValue, context: Context): MathValue {
  const degrees = wholeDegrees(value, context);
  const known = degrees === null ? null : sineOfDegrees(degrees);
  if (known) return known;
  const radians = context.angle === 'degrees' && degrees !== null ? (degrees * Math.PI) / 180 : toRadians(value, context);
  return float(snapToZero(Math.sin(radians), radians));
}

function cosine(value: MathValue, context: Context): MathValue {
  const degrees = wholeDegrees(value, context);
  const known = degrees === null ? null : sineOfDegrees((degrees + 90) % 360);
  if (known) return known;
  const radians = context.angle === 'degrees' && degrees !== null ? (degrees * Math.PI) / 180 : toRadians(value, context);
  return float(snapToZero(Math.cos(radians), radians));
}

function tangent(value: MathValue, context: Context, position: number): MathValue {
  const degrees = wholeDegrees(value, context);
  if (degrees !== null && degrees % 45 === 0) {
    if (degrees % 180 === 90) throw new MathError(`tan is undefined at ${degrees} degrees`, position);
    return exactInteger(degrees % 180 === 0 ? 0n : degrees % 180 === 45 ? 1n : -1n);
  }
  const sin = toNumber(sine(value, context));
  const cos = toNumber(cosine(value, context));
  if (cos === 0) throw new MathError('tan is undefined here: the cosine is 0', position);
  return sin === 0 ? exactInteger(0n) : finite(Math.tan(toRadians(value, context)), position);
}

/** An inverse trigonometric result in the chosen unit. Degrees within rounding error of a whole number become it. */
function fromRadians(radians: number, context: Context): MathValue {
  if (context.angle === 'radians') return float(radians);
  const degrees = (radians * 180) / Math.PI;
  const nearest = Math.round(degrees);
  return float(Math.abs(degrees - nearest) <= 1e-12 * Math.max(1, Math.abs(degrees)) ? nearest : degrees);
}

function inUnitRange(value: MathValue, name: string, position: number): number {
  const x = toNumber(value);
  if (x < -1 || x > 1) throw new MathError(`${name} needs a value from -1 to 1`, position);
  return x;
}

function positive(value: MathValue, name: string, position: number): number {
  if (isNegative(value) || isZero(value)) throw new MathError(`${name} needs a number above 0`, position);
  return toNumber(value);
}

/** log10 of an exact power of ten, such as 1000 or 0.01, as an exact whole number. */
function exactLog10(value: MathValue): MathValue | null {
  if (value.kind !== 'exact') return null;
  const { digits, scale } = normalize(value.value);
  const text = digits.toString();
  if (!/^10*$/.test(text)) return null;
  return exactInteger(BigInt(text.length - 1 - scale));
}

function roundValue(value: MathValue, places: number, mode: 'half' | 'floor' | 'ceil'): MathValue {
  if (value.kind === 'float' && places === 0) {
    const rounded =
      mode === 'floor' ? Math.floor(value.value) : mode === 'ceil' ? Math.ceil(value.value) : Math.sign(value.value) * Math.round(Math.abs(value.value));
    return float(rounded);
  }
  const decimal = value.kind === 'exact' ? value.value : floatToDecimal(value.value);
  return settle(roundDecimal(decimal, places, mode));
}

const unary = (usage: string, apply: (x: MathValue, context: Context, position: number) => MathValue): MathFunction => ({
  usage,
  min: 1,
  max: 1,
  apply: ([x], context, position) => apply(x, context, position),
});

export const FUNCTIONS: Readonly<Record<string, MathFunction>> = {
  sqrt: unary('sqrt(x)', (x, _context, position) => {
    if (isNegative(x)) throw new MathError('sqrt needs a number that is not negative', position);
    const root = x.kind === 'exact' ? exactSquareRoot(x.value) : null;
    return root ? settle(root) : float(Math.sqrt(toNumber(x)));
  }),
  cbrt: unary('cbrt(x)', (x) => float(Math.cbrt(toNumber(x)))),
  abs: unary('abs(x)', (x) => (isNegative(x) ? negate(x) : x)),
  round: {
    usage: 'round(x, places)',
    min: 1,
    max: 2,
    apply: ([x, places], _context, position) => {
      const count = places ? wholeNumber(places) : 0n;
      if (count === null || count < -100n || count > 100n) {
        throw new MathError('round takes a whole number of places from -100 to 100', position);
      }
      return roundValue(x, Number(count), 'half');
    },
  },
  floor: unary('floor(x)', (x) => roundValue(x, 0, 'floor')),
  ceil: unary('ceil(x)', (x) => roundValue(x, 0, 'ceil')),
  min: {
    usage: 'min(a, b, ...)',
    min: 1,
    max: Infinity,
    apply: (args) => args.reduce((least, x) => (compare(x, least) < 0 ? x : least)),
  },
  max: {
    usage: 'max(a, b, ...)',
    min: 1,
    max: Infinity,
    apply: (args) => args.reduce((most, x) => (compare(x, most) > 0 ? x : most)),
  },
  exp: unary('exp(x)', (x, _context, position) => finite(Math.exp(toNumber(x)), position)),
  ln: unary('ln(x)', (x, _context, position) => float(Math.log(positive(x, 'ln', position)))),
  log: unary('log(x)', (x, _context, position) => {
    const x10 = positive(x, 'log', position);
    return exactLog10(x) ?? float(Math.log10(x10));
  }),
  log2: unary('log2(x)', (x, _context, position) => float(Math.log2(positive(x, 'log2', position)))),
  sin: unary('sin(x)', (x, context) => sine(x, context)),
  cos: unary('cos(x)', (x, context) => cosine(x, context)),
  tan: unary('tan(x)', (x, context, position) => tangent(x, context, position)),
  asin: unary('asin(x)', (x, context, position) => fromRadians(Math.asin(inUnitRange(x, 'asin', position)), context)),
  acos: unary('acos(x)', (x, context, position) => fromRadians(Math.acos(inUnitRange(x, 'acos', position)), context)),
  atan: unary('atan(x)', (x, context) => fromRadians(Math.atan(toNumber(x)), context)),
};

/** Names that cannot be given a value. */
export function isReservedName(name: string): boolean {
  return name in CONSTANTS || name in FUNCTIONS;
}

/** True when `name` could still become a known name as the user types on. */
function isUnfinishedName(name: string, context: Context): boolean {
  const known = [...Object.keys(CONSTANTS), ...Object.keys(FUNCTIONS), ...context.variables.keys()];
  return known.some((candidate) => candidate.startsWith(name));
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function evaluateNode(node: Node, context: Context): MathValue {
  switch (node.type) {
    case 'number':
      return settleLiteral(node.text, node.position);
    case 'name': {
      const value = context.variables.get(node.name) ?? (Object.hasOwn(CONSTANTS, node.name) ? CONSTANTS[node.name] : undefined);
      if (value) return value;
      const atEnd = node.end >= context.end;
      if (Object.hasOwn(FUNCTIONS, node.name)) {
        throw new MathError(`${node.name} is a function: write ${FUNCTIONS[node.name].usage}`, node.position, atEnd);
      }
      throw new MathError(`Unknown name ${node.name}`, node.position, atEnd && isUnfinishedName(node.name, context));
    }
    case 'call': {
      if (!Object.hasOwn(FUNCTIONS, node.name)) {
        throw new MathError(`Unknown function ${node.name}`, node.position);
      }
      const fn = FUNCTIONS[node.name];
      const count = node.args.length;
      if (count < fn.min || count > fn.max) {
        const expected =
          fn.min === fn.max ? plural(fn.min, 'argument') : fn.max === Infinity ? `at least ${plural(fn.min, 'argument')}` : `${fn.min} or ${fn.max} arguments`;
        throw new MathError(`${node.name} takes ${expected}, not ${count}: ${fn.usage}`, node.position);
      }
      const args = node.args.map((arg) => evaluateNode(arg, context));
      return fn.apply(args, context, node.position);
    }
    case 'negate':
      return negate(evaluateNode(node.operand, context));
    case 'factorial':
      return factorial(evaluateNode(node.operand, context), node.position);
    case 'binary': {
      const left = evaluateNode(node.left, context);
      const right = evaluateNode(node.right, context);
      return arithmetic(node.operator, left, right, node.position);
    }
  }
}

function settleLiteral(text: string, position: number): MathValue {
  const value = parseLiteral(text);
  if (value.kind === 'float' && !Number.isFinite(value.value)) throw new MathError('This number is too large', position);
  return value;
}

function makeContext(line: string, options: EvaluateOptions): Context {
  return {
    angle: options.angle ?? 'radians',
    variables: options.variables ?? new Map(),
    end: line.trimEnd().length,
  };
}

/** Evaluates one expression. Throws a `MathError` for a mistake or for unfinished input. */
export function evaluateExpression(line: string, options: EvaluateOptions = {}): MathValue {
  return evaluateNode(parseExpression(line), makeContext(line, options));
}

export type LinesResult =
  | { kind: 'empty' }
  | { kind: 'incomplete'; line: number; column: number; message: string }
  | { kind: 'error'; line: number; column: number; message: string }
  | {
      kind: 'value';
      value: MathValue;
      /** The name the last line gave its value to, if it was an assignment. */
      name: string | null;
      /** Every name given a value, in the order first given. */
      variables: [string, MathValue][];
    };

/**
 * Evaluates text line by line. A line may give a name a value, as in `x = 3`, for the lines after it. The result is
 * the value of the last line that is not blank. Lines and columns count from 1.
 */
export function evaluateLines(text: string, options: Omit<EvaluateOptions, 'variables'> = {}): LinesResult {
  const variables = new Map<string, MathValue>();
  let last: { value: MathValue; name: string | null } | null = null;
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === '') continue;
    try {
      const statement = parseStatement(line);
      const context = makeContext(line, { ...options, variables });
      const value = evaluateNode(statement.value, context);
      if (statement.type === 'assign') {
        if (isReservedName(statement.name)) {
          throw new MathError(`${statement.name} is built in and cannot be given another value`, statement.position);
        }
        variables.set(statement.name, value);
        last = { value, name: statement.name };
      } else {
        last = { value, name: null };
      }
    } catch (error) {
      if (!(error instanceof MathError)) throw error;
      return {
        kind: error.incomplete ? 'incomplete' : 'error',
        line: index + 1,
        column: error.position + 1,
        message: error.message,
      };
    }
  }
  if (!last) return { kind: 'empty' };
  return { kind: 'value', value: last.value, name: last.name, variables: [...variables] };
}
