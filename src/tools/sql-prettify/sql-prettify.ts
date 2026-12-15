import { formatDialect, type KeywordCase } from 'sql-formatter';

import { dialectById, type DialectId } from './dialects';
import { keepAsWritten, minifySql } from './minify';

export type Indent = '2' | '4' | 'tab';

export type SqlOptions = {
  dialect: DialectId;
  indent: Indent;
  keywordCase: KeywordCase;
  minify: boolean;
  /** Only when minifying. Hints such as /*+ INDEX(t) *\/ are kept even so. */
  removeComments: boolean;
};

export type SqlProblem = { message: string; line: number | null; column: number | null };

export type SqlResult = { kind: 'empty' } | { kind: 'error'; error: SqlProblem } | { kind: 'ok'; output: string };

/**
 * Formats SQL with sql-formatter. Only whitespace and, if asked, the case of keywords and data types change:
 * literals, quoted names, comments and parameters are kept as written, and this is checked. The formatter does not guess at text it
 * cannot read, so such input gives an error with its place rather than a partly formatted result.
 */
export function formatSql(input: string, options: SqlOptions): SqlResult {
  if (input.trim() === '') return { kind: 'empty' };
  const dialect = dialectById(options.dialect);
  let pretty: string;
  try {
    pretty = formatDialect(input, {
      dialect: dialect.formatter,
      paramTypes: dialect.paramTypes,
      tabWidth: options.indent === '4' ? 4 : 2,
      useTabs: options.indent === 'tab',
      keywordCase: options.keywordCase,
      dataTypeCase: options.keywordCase,
      linesBetweenQueries: 1,
    });
  } catch (error) {
    return { kind: 'error', error: describeError(error) };
  }
  const kept = keepAsWritten(input, pretty, dialect.lex);
  if (kept === null) {
    return { kind: 'error', error: { message: CHANGED, line: null, column: null } };
  }
  if (!options.minify) return { kind: 'ok', output: kept };
  return {
    kind: 'ok',
    output: minifySql(kept, { rules: dialect.lex, removeComments: options.removeComments }),
  };
}

/** A safety net: shown rather than a result that would change a string, a quoted name or a comment. */
export const CHANGED = 'Formatting this would change a string, a quoted name or a comment, so it is not shown.';

const SNIPPET = /^Parse error: Unexpected "([\s\S]*)" at line (\d+) column (\d+)/;
const TOKEN = /^Parse error at token: ([\s\S]*?) at line (\d+) column (\d+)/;

/** Turns the formatter's error into one short sentence and a place, leaving out its grammar dump. */
export function describeError(error: unknown): SqlProblem {
  const text = error instanceof Error ? error.message : String(error);
  const snippet = SNIPPET.exec(text);
  if (snippet) {
    return {
      message: `Cannot read the text starting "${firstLine(snippet[1])}".`,
      line: Number(snippet[2]),
      column: Number(snippet[3]),
    };
  }
  const token = TOKEN.exec(text);
  if (token) {
    const found = token[1];
    return {
      message: /^.EOF.$/.test(found) ? 'The SQL ends too soon.' : `Did not expect "${firstLine(found)}" here.`,
      line: Number(token[2]),
      column: Number(token[3]),
    };
  }
  return { message: firstLine(text) || 'The SQL could not be formatted.', line: null, column: null };
}

function firstLine(text: string): string {
  return text.split('\n')[0].trim();
}

export function problemText(problem: SqlProblem): string {
  if (problem.line === null || problem.column === null) return problem.message;
  return `Line ${problem.line}, column ${problem.column}: ${problem.message}`;
}
