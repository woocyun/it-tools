import type { LexRules } from './dialects';

export type Piece =
  | { kind: 'code'; text: string }
  | { kind: 'literal'; text: string }
  | { kind: 'comment'; text: string; line: boolean };

const SPACE = /[ \t\n\r\f\v]/;
const WORD = /[\p{L}\p{N}_$]/u;
/** Where # starts a comment, it cannot be part of a name. */
const WORD_WITH_HASH = /[\p{L}\p{N}_$#@]/u;
const BRACKETS: Record<string, string> = { '[': ']', '(': ')', '{': '}', '<': '>' };

/**
 * Splits SQL into code, literals (strings, quoted identifiers) and comments, by the same rules the formatter uses,
 * so that nothing inside a literal or comment is ever touched. Unterminated text runs to the end.
 */
export function splitSql(text: string, rules: LexRules): Piece[] {
  const pieces: Piece[] = [];
  let code = '';
  let at = 0;
  const word = rules.hashComments ? WORD : WORD_WITH_HASH;

  const flush = () => {
    if (code) pieces.push({ kind: 'code', text: code });
    code = '';
  };
  const take = (end: number, piece: (text: string) => Piece) => {
    flush();
    const stop = Math.min(end, text.length);
    pieces.push(piece(text.slice(at, stop)));
    at = stop;
  };
  const literal = (end: number) => take(end, (part) => ({ kind: 'literal', text: part }));

  while (at < text.length) {
    const char = text[at];
    const next = text[at + 1];

    if ((char === '-' && next === '-') || (char === '#' && rules.hashComments)) {
      const end = text.indexOf('\n', at);
      take(end < 0 ? text.length : end, (part) => ({ kind: 'comment', text: part, line: true }));
    } else if (char === '/' && next === '*') {
      take(blockCommentEnd(text, at, rules.nestedComments), (part) => ({ kind: 'comment', text: part, line: false }));
    } else if (char === "'" || char === '"') {
      literal(quotedEnd(text, at, rules, ''));
    } else if (char === '`' && rules.backticks) {
      literal(repeatedEnd(text, at, '`'));
    } else if (char === '[' && rules.brackets) {
      literal(repeatedEnd(text, at, ']'));
    } else if (char === '{' && rules.braces) {
      literal(closingEnd(text, at, '}'));
    } else if (char === '$' && rules.dollarQuotes && /^\$\w*\$/.test(text.slice(at, at + 64))) {
      const tag = /^\$\w*\$/.exec(text.slice(at))![0];
      const close = text.indexOf(tag, at + tag.length);
      literal(close < 0 ? text.length : close + tag.length);
    } else if (word.test(char)) {
      let end = at + 1;
      while (end < text.length && word.test(text[end])) end++;
      const name = text.slice(at, end);
      const quote = text[end];
      if (rules.qQuotes && /^n?q$/i.test(name) && quote === "'" && end + 1 < text.length) {
        code += text.slice(at, end);
        at = end;
        literal(qQuoteEnd(text, end));
      } else if (quote === "'" || quote === '"') {
        code += name;
        at = end;
        literal(quotedEnd(text, end, rules, name.toUpperCase()));
      } else {
        code += name;
        at = end;
      }
    } else {
      code += char;
      at++;
    }
  }
  flush();
  return pieces;
}

function blockCommentEnd(text: string, start: number, nested: boolean): number {
  let depth = 0;
  for (let at = start; at < text.length - 1; at++) {
    if (text[at] === '/' && text[at + 1] === '*' && (nested || depth === 0)) {
      depth++;
      at++;
    } else if (text[at] === '*' && text[at + 1] === '/') {
      depth--;
      at++;
      if (depth === 0) return at + 1;
    }
  }
  return text.length;
}

/** A single- or double-quoted literal starting at `start`, after an optional prefix such as E, N or R. */
function quotedEnd(text: string, start: number, rules: LexRules, prefix: string): number {
  const quote = text[start];
  const single = quote === "'";
  if (rules.tripleQuotes && text.startsWith(quote.repeat(3), start)) {
    // Backslash escapes, as the formatter reads them.
    for (let at = start + 3; at < text.length; at++) {
      if (text[at] === '\\') at++;
      else if (text.startsWith(quote.repeat(3), at)) return at + 3;
    }
    return text.length;
  }
  const raw = (single ? rules.singleRaw : rules.doubleRaw).includes(prefix);
  const backslashRule = single ? rules.singleBackslash : rules.doubleBackslash;
  const backslash =
    !raw && (typeof backslashRule === 'boolean' ? backslashRule : backslashRule.includes(prefix));
  const doubled = !raw && rules.doubledQuotes;
  for (let at = start + 1; at < text.length; at++) {
    if (backslash && text[at] === '\\') at++;
    else if (text[at] === quote) {
      if (doubled && text[at + 1] === quote) at++;
      else return at + 1;
    }
  }
  return text.length;
}

/** Backtick or bracket quoting, where the closing character doubled stands for itself. */
function repeatedEnd(text: string, start: number, close: string): number {
  for (let at = start + 1; at < text.length; at++) {
    if (text[at] === close) {
      if (text[at + 1] === close) at++;
      else return at + 1;
    }
  }
  return text.length;
}

function closingEnd(text: string, start: number, close: string): number {
  const end = text.indexOf(close, start + 1);
  return end < 0 ? text.length : end + 1;
}

/** Oracle's q'Xtext X' quoting, where the quote opens at `start`. */
function qQuoteEnd(text: string, start: number): number {
  const open = text[start + 1];
  if (open === undefined || SPACE.test(open)) return closingEnd(text, start, "'");
  const close = (BRACKETS[open] ?? open) + "'";
  const end = text.indexOf(close, start + 2);
  return end < 0 ? text.length : end + close.length;
}

/**
 * The formatter re-indents comments that span several lines. This puts every comment back as written, and checks
 * that every literal came through unchanged. Null if the two texts do not line up, which should never happen.
 */
export function keepAsWritten(input: string, output: string, rules: LexRules): string | null {
  const before = splitSql(input, rules).filter((piece) => piece.kind !== 'code');
  const after = splitSql(output, rules);
  let next = 0;
  const restored = after.map((piece) => {
    if (piece.kind === 'code') return piece.text;
    const original = before[next++];
    if (!original || original.kind !== piece.kind) return null;
    if (piece.kind === 'literal') return piece.text === original.text ? piece.text : null;
    return original.text;
  });
  if (next !== before.length || restored.includes(null)) return null;
  return restored.join('');
}

/** Hints (/*+ ... *\/, --+ ...) and MySQL's version comments (/*! ... *\/) change how a query runs, so they stay. */
function isHint(comment: string): boolean {
  return /^(\/\*[+!]|--\+)/.test(comment);
}

export type MinifyOptions = {
  rules: LexRules;
  removeComments: boolean;
};

const NO_SPACE_AFTER = new Set(['(', ',']);
const NO_SPACE_BEFORE = new Set([')', ',', ';']);

/**
 * Puts each statement on one line. Runs of spaces and line breaks between tokens become one space, or none next
 * to brackets and commas. Literals are kept exactly; a line comment that is kept still ends its line.
 */
export function minifySql(text: string, { rules, removeComments }: MinifyOptions): string {
  let out = '';
  // Whitespace waiting to be written: none, a space, or a line break.
  let gap: '' | ' ' | '\n' = '';

  const write = (part: string) => {
    if (out !== '' && gap !== '') {
      const last = out[out.length - 1];
      if (gap === '\n') out = out.replace(/[ ]+$/, '') + '\n';
      else if (!NO_SPACE_AFTER.has(last) && !NO_SPACE_BEFORE.has(part[0]) && last !== '\n') out += ' ';
    }
    gap = '';
    out += part;
  };
  const widen = (to: ' ' | '\n') => {
    if (gap !== '\n') gap = to;
  };

  for (const piece of splitSql(text, rules)) {
    if (piece.kind === 'literal') write(piece.text);
    else if (piece.kind === 'comment') {
      if (removeComments && !isHint(piece.text)) widen(' ');
      else {
        widen(' ');
        write(piece.text);
        if (piece.line) gap = '\n';
      }
    } else {
      for (const part of piece.text.split(/([ \t\n\r\f\v]+|;)/)) {
        if (part === '') continue;
        if (SPACE.test(part[0])) widen(' ');
        else if (part === ';') {
          write(';');
          gap = '\n';
        } else write(part);
      }
    }
  }
  return out;
}
