/**
 * Splits shell command lines into words, as a POSIX shell does before running them, without running or expanding
 * anything.
 *
 * Quotes and backslashes are removed as the shell removes them: `'...'` keeps everything as written, `"..."` keeps
 * everything but `\$`, `` \` ``, `\"`, `\\` and line continuations, and an unquoted backslash keeps the next character.
 * A backslash at the end of a line joins it to the next line. `$'...'` understands the common escapes (`\n`, `\t`,
 * `\\`, `\'`, `\"`, `\xHH`).
 *
 * Variables (`$NAME`, `${...}`, `$1`, `$?`) and command substitutions (`$(...)`, `` `...` ``) are not expanded: they
 * are kept as written, in their own parts of the word, so a caller can tell them from text that only looks like them,
 * such as `'$HOME'`.
 *
 * Commands are separated by unquoted new lines, `;`, `&&`, `||`, `|` and `&`. A `#` at the start of a word starts a
 * comment that runs to the end of the line.
 */

export type ShellWordPart =
  /** Text, with quotes and escapes removed. A `$` in it is a plain dollar sign. */
  | { kind: 'text'; text: string }
  /** A variable as written, such as `$HOME`, `${PORT:-80}` or `$1`. */
  | { kind: 'variable'; text: string }
  /** A command substitution as written, such as `$(pwd)` or `` `date` ``. */
  | { kind: 'command'; text: string };

export type ShellWord = {
  /** The word as the shell would see it if variables and substitutions were left as written. */
  text: string;
  /** Neighbouring text parts are joined, and empty ones left out: `""` is a word with no parts. */
  parts: ShellWordPart[];
};

export type ShellSplitResult =
  | { ok: true; commands: ShellWord[][] }
  /** `index` is where the problem starts in the input, counted in UTF-16 code units from 0. */
  | { ok: false; message: string; index: number };

const NAME_START = /[A-Za-z_]/;
const NAME_CHAR = /[A-Za-z0-9_]/;
const SPECIAL_VARIABLE = /[0-9@*#?$!-]/;

const ANSI_ESCAPES: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  a: '\x07',
  b: '\b',
  e: '\x1b',
  E: '\x1b',
  f: '\f',
  v: '\v',
  '\\': '\\',
  "'": "'",
  '"': '"',
  '?': '?',
};

class Failure {
  constructor(
    readonly message: string,
    readonly index: number,
  ) {}
}

export function splitShellCommands(input: string): ShellSplitResult {
  try {
    return { ok: true, commands: split(input.replace(/\r\n?/g, '\n')) };
  } catch (error) {
    if (error instanceof Failure) return { ok: false, message: error.message, index: error.index };
    throw error;
  }
}

function split(input: string): ShellWord[][] {
  const commands: ShellWord[][] = [];
  let command: ShellWord[] = [];
  let parts: ShellWordPart[] | null = null;
  let i = 0;

  const add = (kind: ShellWordPart['kind'], text: string) => {
    parts ??= [];
    const last = parts[parts.length - 1];
    if (kind === 'text' && last?.kind === 'text') last.text += text;
    else parts.push({ kind, text });
  };
  const endWord = () => {
    if (parts === null) return;
    const kept = parts.filter((part) => part.text !== '');
    command.push({ text: kept.map((part) => part.text).join(''), parts: kept });
    parts = null;
  };
  const endCommand = () => {
    endWord();
    if (command.length > 0) commands.push(command);
    command = [];
  };

  while (i < input.length) {
    const c = input[i];
    if (c === '\\') {
      if (input[i + 1] === '\n') {
        i += 2;
      } else if (i + 1 < input.length) {
        add('text', input[i + 1]);
        i += 2;
      } else {
        // A backslash at the very end has nothing to escape; the shell would wait for more input.
        add('text', '\\');
        i += 1;
      }
    } else if (c === "'") {
      const end = input.indexOf("'", i + 1);
      if (end < 0) throw new Failure('A single quote is not closed.', i);
      add('text', input.slice(i + 1, end));
      i = end + 1;
    } else if (c === '"') {
      i = readDoubleQuoted(input, i, add);
    } else if (c === '$') {
      if (input[i + 1] === "'") i = readAnsiQuoted(input, i, add);
      else i = readDollar(input, i, add);
    } else if (c === '`') {
      const end = findBacktick(input, i);
      add('command', input.slice(i, end + 1));
      i = end + 1;
    } else if (c === ' ' || c === '\t') {
      endWord();
      i += 1;
    } else if (c === '\n' || c === ';') {
      endCommand();
      i += 1;
    } else if (c === '&' || c === '|') {
      // `2>&1` and `>&2` keep their `&`.
      const previous = input[i - 1];
      if (c === '&' && parts !== null && (previous === '>' || previous === '<')) {
        add('text', c);
        i += 1;
      } else {
        endCommand();
        i += input[i + 1] === c ? 2 : 1;
      }
    } else if (c === '#' && parts === null) {
      const end = input.indexOf('\n', i);
      i = end < 0 ? input.length : end;
    } else {
      add('text', c);
      i += 1;
    }
  }
  endCommand();
  return commands;
}

type Add = (kind: ShellWordPart['kind'], text: string) => void;

/** Reads `"..."` starting at its opening quote; returns the index after the closing quote. */
function readDoubleQuoted(input: string, start: number, add: Add): number {
  // An empty pair of quotes still makes a word.
  add('text', '');
  let i = start + 1;
  while (i < input.length) {
    const c = input[i];
    if (c === '"') return i + 1;
    if (c === '\\') {
      const next = input[i + 1];
      if (next === '\n') {
        i += 2;
      } else if (next === '$' || next === '`' || next === '"' || next === '\\') {
        add('text', next);
        i += 2;
      } else {
        add('text', '\\');
        i += 1;
      }
    } else if (c === '$') {
      i = readDollar(input, i, add);
    } else if (c === '`') {
      const end = findBacktick(input, i);
      add('command', input.slice(i, end + 1));
      i = end + 1;
    } else {
      add('text', c);
      i += 1;
    }
  }
  throw new Failure('A double quote is not closed.', start);
}

/** Reads `$'...'` starting at its `$`; returns the index after the closing quote. */
function readAnsiQuoted(input: string, start: number, add: Add): number {
  add('text', '');
  let i = start + 2;
  while (i < input.length) {
    const c = input[i];
    if (c === "'") return i + 1;
    if (c === '\\' && i + 1 < input.length) {
      const next = input[i + 1];
      const hex = next === 'x' ? /^[0-9A-Fa-f]{1,2}/.exec(input.slice(i + 2, i + 4)) : null;
      if (hex) {
        add('text', String.fromCharCode(parseInt(hex[0], 16)));
        i += 2 + hex[0].length;
      } else if (next in ANSI_ESCAPES) {
        add('text', ANSI_ESCAPES[next]);
        i += 2;
      } else {
        add('text', '\\' + next);
        i += 2;
      }
    } else {
      add('text', c);
      i += 1;
    }
  }
  throw new Failure('A $\'...\' quote is not closed.', start);
}

/** Reads what follows a `$`; returns the index after it. A `$` that starts nothing is plain text. */
function readDollar(input: string, start: number, add: Add): number {
  const next = input[start + 1] ?? '';
  if (next === '{') {
    const end = findClosing(input, start + 1, '{', '}');
    if (end < 0) throw new Failure('A ${ is not closed.', start);
    add('variable', input.slice(start, end + 1));
    return end + 1;
  }
  if (next === '(') {
    const end = findClosing(input, start + 1, '(', ')');
    if (end < 0) throw new Failure('A $( is not closed.', start);
    add('command', input.slice(start, end + 1));
    return end + 1;
  }
  if (NAME_START.test(next)) {
    let end = start + 2;
    while (end < input.length && NAME_CHAR.test(input[end])) end += 1;
    add('variable', input.slice(start, end));
    return end;
  }
  if (next !== '' && SPECIAL_VARIABLE.test(next)) {
    add('variable', input.slice(start, start + 2));
    return start + 2;
  }
  add('text', '$');
  return start + 1;
}

/** The index of the bracket closing the one at `open`, skipping quoted text, or -1. */
function findClosing(input: string, open: number, opening: string, closing: string): number {
  let depth = 0;
  for (let i = open; i < input.length; i += 1) {
    const c = input[i];
    if (c === '\\') {
      i += 1;
    } else if (c === "'" && opening === '(') {
      const end = input.indexOf("'", i + 1);
      if (end < 0) return -1;
      i = end;
    } else if (c === '"' && opening === '(') {
      let end = i + 1;
      while (end < input.length && input[end] !== '"') end += input[end] === '\\' ? 2 : 1;
      if (end >= input.length) return -1;
      i = end;
    } else if (c === opening) {
      depth += 1;
    } else if (c === closing) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findBacktick(input: string, start: number): number {
  for (let i = start + 1; i < input.length; i += 1) {
    if (input[i] === '\\') i += 1;
    else if (input[i] === '`') return i;
  }
  throw new Failure('A backquote is not closed.', start);
}
