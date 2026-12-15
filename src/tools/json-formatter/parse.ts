/**
 * A JSON value as it was written. Numbers and strings keep their source text
 * and objects keep their members as lists, so nothing is lost that a
 * JavaScript value cannot hold: the digits of a large number, a repeated key,
 * or the order of keys that look like numbers.
 */
export type JsonNode =
  /** The source text of a string, number, `true`, `false` or `null`. */
  string | JsonArray | JsonObject;

export type JsonArray = { type: 'array'; values: JsonNode[] };

/** `keys[n]` is the source text of the key of `values[n]`, quotes included. */
export type JsonObject = { type: 'object'; keys: string[]; values: JsonNode[] };

export type JsonError = {
  message: string;
  /** Counted from 1. */
  line: number;
  /** Counted from 1, in characters. */
  column: number;
};

export type ParseResult =
  /** `node` is null when there is nothing but whitespace. */
  { ok: true; node: JsonNode | null } | { ok: false; error: JsonError };

const TAB = 0x09;
const LINE_FEED = 0x0a;
const CARRIAGE_RETURN = 0x0d;
const SPACE = 0x20;
const DOUBLE_QUOTE = 0x22;
const BACKSLASH = 0x5c;
const BYTE_ORDER_MARK = 0xfeff;

const NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;
/** A word or number, valid or not, read in one piece so that an error can show all of it. */
const WORD = /[\p{L}\p{N}_$.+-]+/uy;
const ESCAPE = /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/y;
/** Characters that cannot be seen, so an error shows their code instead. */
const INVISIBLE = /[\p{C}\p{Z}]/u;

/** The longest word an error shows in full. */
const MAX_WORD_LENGTH = 20;

class SyntaxProblem extends Error {
  readonly index: number;

  constructor(message: string, index: number) {
    super(message);
    this.index = index;
  }
}

/**
 * Reads JSON as defined by RFC 8259, with no extensions. A byte order mark at
 * the start is ignored.
 *
 * Open arrays and objects are kept on a list instead of the call stack, so
 * input can be nested to any depth.
 */
export function parseJson(input: string): ParseResult {
  const text = input.charCodeAt(0) === BYTE_ORDER_MARK ? input.slice(1) : input;
  try {
    return { ok: true, node: parse(text) };
  } catch (error) {
    if (!(error instanceof SyntaxProblem)) throw error;
    return { ok: false, error: { message: error.message, ...lineAndColumn(text, error.index) } };
  }
}

function parse(text: string): JsonNode | null {
  const open: { node: JsonArray | JsonObject; index: number }[] = [];
  let index = skipWhitespace(text, 0);
  if (index === text.length) return null;

  function problem(expected: string): SyntaxProblem {
    if (index < text.length) return new SyntaxProblem(unexpected(text, index, expected), index);
    const last = open[open.length - 1];
    return new SyntaxProblem(`This "${last.node.type === 'array' ? '[' : '{'}" is not closed.`, last.index);
  }

  /** Reads a key and its colon, up to the start of the value. */
  function readKey(object: JsonObject) {
    if (text.charCodeAt(index) !== DOUBLE_QUOTE) {
      if (wordAt(text, index)) throw new SyntaxProblem('Object keys need double quotes.', index);
      throw problem('a key in double quotes');
    }
    const end = stringEnd(text, index);
    object.keys.push(text.slice(index, end));
    index = skipWhitespace(text, end);
    if (text[index] !== ':') throw problem('a colon after the key');
    index = skipWhitespace(text, index + 1);
  }

  for (;;) {
    // A value starts here.
    let value: JsonNode;
    const character = text[index];
    if (character === '[' || character === '{') {
      value = character === '[' ? { type: 'array', values: [] } : { type: 'object', keys: [], values: [] };
      open.push({ node: value, index });
      index = skipWhitespace(text, index + 1);
      if (text[index] !== closer(value)) {
        if (value.type === 'object') readKey(value);
        continue;
      }
      open.pop();
      index += 1;
    } else if (character === '"') {
      const end = stringEnd(text, index);
      value = text.slice(index, end);
      index = end;
    } else {
      const word = wordAt(text, index);
      if (!word) throw problem('a value');
      if (word !== 'true' && word !== 'false' && word !== 'null' && !NUMBER.test(word)) {
        const what = /^[+-]?\.?[0-9]|^[+-.]/.test(word) ? 'a valid number' : 'a JSON value';
        throw new SyntaxProblem(`"${shorten(word)}" is not ${what}.`, index);
      }
      value = word;
      index += word.length;
    }

    // The value ends here, and so may the arrays and objects around it.
    for (;;) {
      index = skipWhitespace(text, index);
      if (open.length === 0) {
        if (index < text.length) throw new SyntaxProblem('There is more text after the end of the JSON.', index);
        return value;
      }
      const { node } = open[open.length - 1];
      node.values.push(value);
      if (text[index] === closer(node)) {
        open.pop();
        index += 1;
        value = node;
        continue;
      }
      if (text[index] !== ',') throw problem(`a comma or "${closer(node)}"`);
      const comma = index;
      index = skipWhitespace(text, index + 1);
      if (text[index] === closer(node)) {
        throw new SyntaxProblem(`There is an extra comma before "${closer(node)}".`, comma);
      }
      if (node.type === 'object') readKey(node);
      break;
    }
  }
}

function closer(node: JsonArray | JsonObject): string {
  return node.type === 'array' ? ']' : '}';
}

function skipWhitespace(text: string, from: number): number {
  let index = from;
  for (; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code !== SPACE && code !== LINE_FEED && code !== CARRIAGE_RETURN && code !== TAB) break;
  }
  return index;
}

/** The index after the closing quote of the string that starts at `start`. */
function stringEnd(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code === DOUBLE_QUOTE) return index + 1;
    if (code === LINE_FEED || code === CARRIAGE_RETURN) {
      throw new SyntaxProblem('This string is not closed on the line it starts on.', start);
    }
    if (code < SPACE) {
      const name = code === TAB ? 'A tab' : `The control character ${codePointName(code)}`;
      const escape = code === TAB ? '\\t' : `\\u${hex(code)}`;
      throw new SyntaxProblem(`${name} in a string must be written as ${escape}.`, index);
    }
    if (code === BACKSLASH) {
      ESCAPE.lastIndex = index;
      const escape = ESCAPE.exec(text);
      if (!escape) throw new SyntaxProblem(badEscape(text, index), index);
      index += escape[0].length;
    } else {
      index += 1;
    }
  }
  throw new SyntaxProblem('This string is not closed.', start);
}

function badEscape(text: string, index: number): string {
  const next = text.codePointAt(index + 1);
  if (next === undefined) return 'There is nothing after this backslash.';
  const character = String.fromCodePoint(next);
  if (character === 'u') return '"\\u" needs four hex digits after it.';
  if (INVISIBLE.test(character)) return 'A backslash in a string must be written as \\\\.';
  return `"\\${character}" is not a valid escape. A backslash must be written as \\\\.`;
}

function wordAt(text: string, index: number): string | undefined {
  WORD.lastIndex = index;
  return WORD.exec(text)?.[0];
}

/** Explains the character at `index`, where something else should be. */
function unexpected(text: string, index: number, expected: string): string {
  const character = String.fromCodePoint(text.codePointAt(index) ?? 0);
  if (/[\u201C-\u201F]/.test(character)) return 'Strings need straight double quotes, not curly ones.';
  if (/['`\u2018-\u201B]/.test(character)) return 'Strings need double quotes, not single quotes.';
  if (/^\/[/*]/.test(text.slice(index, index + 2)) || character === '#') return 'JSON cannot have comments.';
  const word = wordAt(text, index);
  let found = `"${character}"`;
  if (word) found = `"${shorten(word)}"`;
  else if (character === '"') found = 'a string';
  else if (INVISIBLE.test(character)) found = `the invisible character ${codePointName(character.codePointAt(0) ?? 0)}`;
  return `Expected ${expected}, not ${found}.`;
}

function shorten(word: string): string {
  const characters = Array.from(word.slice(0, 2 * MAX_WORD_LENGTH + 2));
  return characters.length > MAX_WORD_LENGTH ? `${characters.slice(0, MAX_WORD_LENGTH).join('')}…` : word;
}

function hex(code: number): string {
  return code.toString(16).toUpperCase().padStart(4, '0');
}

function codePointName(code: number): string {
  return `U+${hex(code)}`;
}

/** An emoji counts as one column. CRLF, LF and CR each end a line. */
function lineAndColumn(text: string, index: number): { line: number; column: number } {
  const lines = text.slice(0, index).split(/\r\n|\n|\r/);
  return { line: lines.length, column: Array.from(lines[lines.length - 1]).length + 1 };
}
