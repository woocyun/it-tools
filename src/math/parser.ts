/**
 * Reads one line of a mathematical expression into a tree, by recursive descent. No JavaScript is evaluated.
 *
 * From loosest to tightest:
 *
 *   statement  = name "=" sum | sum
 *   sum        = product (("+" | "-") product)*
 *   product    = signed (("*" | "/" | "%") signed)*
 *   signed     = ("+" | "-") signed | power
 *   power      = factorial ("^" signed)?          right-associative: 2^3^2 is 2^(3^2)
 *   factorial  = primary "!"*
 *   primary    = number | name | name "(" arguments ")" | "(" sum ")"
 *
 * So ^ binds tighter than a leading minus (-2^2 is -4) and ! tighter than ^ (2^3! is 2^6). `**` is another way to
 * write ^. Numbers are digits with an optional decimal point and exponent, as in 1.5e-3; `_` may sit between digits
 * as a thousands separator (1_000_000). Commas separate function arguments, so they cannot be decimal points.
 */

export type Node =
  | { type: 'number'; text: string; position: number }
  | { type: 'name'; name: string; position: number; end: number }
  | { type: 'call'; name: string; args: Node[]; position: number; end: number }
  | { type: 'negate'; operand: Node; position: number }
  | { type: 'binary'; operator: BinaryOperator; left: Node; right: Node; position: number }
  | { type: 'factorial'; operand: Node; position: number };

export type BinaryOperator = '+' | '-' | '*' | '/' | '%' | '^';

export type Statement =
  | { type: 'assign'; name: string; position: number; value: Node }
  | { type: 'expression'; value: Node };

/**
 * A problem at `position`, a code unit offset from 0 in the line. `incomplete` marks input that is fine so far but
 * not finished, such as `2 +` or `sqrt(`, which a screen evaluating as the user types should not call an error.
 */
export class MathError extends Error {
  constructor(
    message: string,
    readonly position: number,
    readonly incomplete = false,
  ) {
    super(message);
    this.name = 'MathError';
  }
}

type Token =
  | { type: 'number'; text: string; position: number; end: number }
  | { type: 'name'; name: string; position: number; end: number }
  | { type: 'symbol'; symbol: string; position: number; end: number }
  | { type: 'end'; position: number; end: number };

/** Typographic characters that pasted text or other keyboards may contain, and what they stand for. */
const LOOKALIKES: Record<string, string> = {
  '\u00d7': '*', // multiplication sign
  '\u22c5': '*', // dot operator
  '\u00f7': '/', // division sign
  '\u2212': '-', // minus sign
  '\u2013': '-', // en dash
};

const SYMBOLS = '+-*/%^!(),=';

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '9';
}

function isNameStart(char: string | undefined): boolean {
  return char !== undefined && /[A-Za-z_]/.test(char);
}

function isNamePart(char: string | undefined): boolean {
  return char !== undefined && /\w/.test(char);
}

/** Reads digits with `_` separators from `start`, returning them without the separators and where they end. */
function readDigits(text: string, start: number): { digits: string; end: number } {
  let digits = '';
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (isDigit(char)) {
      digits += char;
      index += 1;
    } else if (char === '_' && digits !== '') {
      if (isDigit(text[index + 1])) {
        index += 1;
      } else if (index + 1 >= text.length) {
        throw new MathError('Unfinished number', index, true);
      } else {
        throw new MathError('A _ separator must sit between two digits', index);
      }
    } else {
      break;
    }
  }
  return { digits, end: index };
}

function readNumber(text: string, start: number): Token {
  const whole = readDigits(text, start);
  let index = whole.end;
  let literal = whole.digits;
  if (text[index] === '.') {
    const fraction = readDigits(text, index + 1);
    if (whole.digits === '' && fraction.digits === '') {
      if (index + 1 >= text.length) throw new MathError('Unfinished number', start, true);
      throw new MathError('A decimal point needs digits next to it', index);
    }
    literal += `.${fraction.digits}`;
    index = fraction.end;
    if (text[index] === '.') throw new MathError('A number can have only one decimal point', index);
  }
  if (text[index] === 'e' || text[index] === 'E') {
    let next = index + 1;
    const sign = text[next] === '+' || text[next] === '-' ? text[next] : '';
    if (sign) next += 1;
    if (isDigit(text[next])) {
      const exponent = readDigits(text, next);
      literal += `e${sign}${exponent.digits}`;
      index = exponent.end;
    } else if (next >= text.length) {
      throw new MathError('Unfinished exponent', index, true);
    }
    // Otherwise the e starts a name, and the parser asks for an operator before it.
  }
  if (literal.startsWith('.')) literal = `0${literal}`;
  return { type: 'number', text: literal, position: start, end: index };
}

export function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < line.length) {
    const char = line[index];
    if (/\s/.test(char)) {
      index += 1;
    } else if (isDigit(char) || (char === '.' && (isDigit(line[index + 1]) || index + 1 >= line.length))) {
      const token = readNumber(line, index);
      tokens.push(token);
      index = token.end;
    } else if (char === '.') {
      throw new MathError('A decimal point needs digits next to it', index);
    } else if (isNameStart(char)) {
      let end = index + 1;
      while (isNamePart(line[end])) end += 1;
      tokens.push({ type: 'name', name: line.slice(index, end), position: index, end });
      index = end;
    } else if (char === '\u03c0') {
      tokens.push({ type: 'name', name: 'pi', position: index, end: index + 1 });
      index += 1;
    } else if (char === '*' && line[index + 1] === '*') {
      tokens.push({ type: 'symbol', symbol: '^', position: index, end: index + 2 });
      index += 2;
    } else if (char === '\u2014') {
      // iOS turns two typed hyphens into an em dash, so it stands for both of them.
      tokens.push({ type: 'symbol', symbol: '-', position: index, end: index + 1 });
      tokens.push({ type: 'symbol', symbol: '-', position: index, end: index + 1 });
      index += 1;
    } else if (SYMBOLS.includes(char) || char in LOOKALIKES) {
      tokens.push({ type: 'symbol', symbol: LOOKALIKES[char] ?? char, position: index, end: index + 1 });
      index += 1;
    } else {
      const shown = String.fromCodePoint(line.codePointAt(index) ?? 0);
      throw new MathError(`"${shown}" is not part of an expression`, index);
    }
  }
  tokens.push({ type: 'end', position: line.length, end: line.length });
  return tokens;
}

function describe(token: Token): string {
  switch (token.type) {
    case 'number':
      return token.text;
    case 'name':
      return token.name;
    case 'symbol':
      return token.symbol;
    case 'end':
      return 'the end';
  }
}

class Parser {
  private index = 0;

  constructor(private readonly tokens: Token[]) {}

  private get current(): Token {
    return this.tokens[this.index];
  }

  private isSymbol(symbol: string, offset = 0): boolean {
    const token = this.tokens[this.index + offset];
    return token?.type === 'symbol' && token.symbol === symbol;
  }

  private advance(): Token {
    const token = this.current;
    if (token.type !== 'end') this.index += 1;
    return token;
  }

  statement(): Statement {
    const first = this.current;
    if (first.type === 'name' && this.isSymbol('=', 1)) {
      this.index += 2;
      const value = this.sum();
      this.finish();
      return { type: 'assign', name: first.name, position: first.position, value };
    }
    const value = this.sum();
    this.finish();
    return { type: 'expression', value };
  }

  private finish() {
    const token = this.current;
    if (token.type === 'end') return;
    if (this.isSymbol(')')) throw new MathError('This ) has no matching (', token.position);
    if (this.isSymbol(',')) throw new MathError('A comma only separates the arguments of a function', token.position);
    if (this.isSymbol('=')) throw new MathError('Only a name can be given a value, as in x = 3', token.position);
    throw new MathError(`Missing an operator, such as *, before ${describe(token)}`, token.position);
  }

  private sum(): Node {
    let left = this.product();
    while (this.isSymbol('+') || this.isSymbol('-')) {
      const operator = this.advance() as Extract<Token, { type: 'symbol' }>;
      const right = this.product();
      left = { type: 'binary', operator: operator.symbol as BinaryOperator, left, right, position: operator.position };
    }
    return left;
  }

  private product(): Node {
    let left = this.signed();
    while (this.isSymbol('*') || this.isSymbol('/') || this.isSymbol('%')) {
      const operator = this.advance() as Extract<Token, { type: 'symbol' }>;
      const right = this.signed();
      left = { type: 'binary', operator: operator.symbol as BinaryOperator, left, right, position: operator.position };
    }
    return left;
  }

  private signed(): Node {
    if (this.isSymbol('-')) {
      const { position } = this.advance();
      return { type: 'negate', operand: this.signed(), position };
    }
    if (this.isSymbol('+')) {
      this.advance();
      return this.signed();
    }
    return this.power();
  }

  private power(): Node {
    const base = this.factorial();
    if (!this.isSymbol('^')) return base;
    const { position } = this.advance();
    return { type: 'binary', operator: '^', left: base, right: this.signed(), position };
  }

  private factorial(): Node {
    let operand = this.primary();
    while (this.isSymbol('!')) {
      const { position } = this.advance();
      operand = { type: 'factorial', operand, position };
    }
    return operand;
  }

  private primary(): Node {
    const token = this.current;
    if (token.type === 'end') throw new MathError('Expected a number, a name or (', token.position, true);
    if (token.type === 'number') {
      this.advance();
      return { type: 'number', text: token.text, position: token.position };
    }
    if (token.type === 'name') {
      this.advance();
      if (!this.isSymbol('(')) return { type: 'name', name: token.name, position: token.position, end: token.end };
      this.advance();
      const args: Node[] = [];
      if (!this.isSymbol(')')) {
        args.push(this.sum());
        while (this.isSymbol(',')) {
          this.advance();
          args.push(this.sum());
        }
      }
      const end = this.closing(`${token.name}(`);
      return { type: 'call', name: token.name, args, position: token.position, end };
    }
    if (this.isSymbol('(')) {
      const open = this.advance();
      const value = this.sum();
      if (this.isSymbol(',')) {
        throw new MathError('A comma only separates the arguments of a function', this.current.position);
      }
      this.closing('(', open.position);
      return value;
    }
    if (this.isSymbol(')')) {
      throw new MathError('Expected a number, a name or ( before this )', token.position);
    }
    throw new MathError(`Expected a number, a name or ( before ${describe(token)}`, token.position);
  }

  /** Reads the ) that closes `opening`, returning where it ends. */
  private closing(opening: string, openPosition?: number): number {
    const token = this.current;
    if (this.isSymbol(')')) return this.advance().end;
    if (token.type === 'end') {
      throw new MathError(`Missing ) to close ${opening}`, openPosition ?? token.position, true);
    }
    throw new MathError(`Missing an operator, such as *, before ${describe(token)}`, token.position);
  }
}

/** Parses one line. Throws a `MathError` for a mistake or for unfinished input. */
export function parseStatement(line: string): Statement {
  return new Parser(tokenize(line)).statement();
}

/** Parses one expression, with no assignment. Throws a `MathError` for a mistake or for unfinished input. */
export function parseExpression(line: string): Node {
  const statement = parseStatement(line);
  if (statement.type === 'assign') {
    throw new MathError('Only a name can be given a value, as in x = 3', line.indexOf('='));
  }
  return statement.value;
}
