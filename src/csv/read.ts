import type { Delimiter } from './write';

export type CsvError = {
  message: string;
  /** Counted from 1. */
  line: number;
  /** Counted from 1, in characters. */
  column: number;
};

export type ReadResult = { ok: true; rows: string[][] } | { ok: false; error: CsvError };

const BYTE_ORDER_MARK = 0xfeff;

class CsvProblem extends Error {
  readonly index: number;

  constructor(message: string, index: number) {
    super(message);
    this.index = index;
  }
}

/**
 * Reads CSV as RFC 4180 describes it. A field in double quotes can hold the
 * delimiter, line breaks and double quotes written twice.
 *
 * Also accepted, as most spreadsheets write them: LF or CR alone as line
 * endings, a byte order mark at the start, and a double quote inside a field
 * that does not start with one, which is kept as it is. A line break after the
 * last record does not start another one. A blank line is a record with one
 * empty field.
 */
export function readCsv(input: string, delimiter: Delimiter): ReadResult {
  const text = input.charCodeAt(0) === BYTE_ORDER_MARK ? input.slice(1) : input;
  try {
    return { ok: true, rows: read(text, delimiter) };
  } catch (error) {
    if (!(error instanceof CsvProblem)) throw error;
    return { ok: false, error: { message: error.message, ...lineAndColumn(text, error.index) } };
  }
}

function read(text: string, delimiter: Delimiter): string[][] {
  const rows: string[][] = [];
  if (text === '') return rows;
  let row: string[] = [];
  let index = 0;
  for (;;) {
    // A field starts here.
    let field: string;
    if (text[index] === '"') {
      const start = index;
      const parts: string[] = [];
      index += 1;
      for (;;) {
        const quote = text.indexOf('"', index);
        if (quote === -1) throw new CsvProblem('This quoted field is not closed.', start);
        parts.push(text.slice(index, quote));
        if (text[quote + 1] === '"') {
          parts.push('"');
          index = quote + 2;
        } else {
          index = quote + 1;
          break;
        }
      }
      field = parts.join('');
      const next = text[index];
      if (index < text.length && next !== delimiter && next !== '\r' && next !== '\n') {
        throw new CsvProblem(
          `Expected ${delimiterName(delimiter)} or a line break after the closing quote. A double quote inside a quoted field must be written twice.`,
          index,
        );
      }
    } else {
      let end = index;
      while (end < text.length) {
        const character = text[end];
        if (character === delimiter || character === '\r' || character === '\n') break;
        end += 1;
      }
      field = text.slice(index, end);
      index = end;
    }
    row.push(field);

    // The field ends here, and so may the record.
    if (text[index] === delimiter) {
      index += 1;
      continue;
    }
    rows.push(row);
    row = [];
    if (text[index] === '\r') index += 1;
    if (text[index] === '\n') index += 1;
    if (index >= text.length) return rows;
  }
}

function delimiterName(delimiter: Delimiter): string {
  if (delimiter === ',') return 'a comma';
  if (delimiter === ';') return 'a semicolon';
  return 'a tab';
}

/** An emoji counts as one column. CRLF, LF and CR each end a line. */
function lineAndColumn(text: string, index: number): { line: number; column: number } {
  const lines = text.slice(0, index).split(/\r\n|\n|\r/);
  return { line: lines.length, column: Array.from(lines[lines.length - 1]).length + 1 };
}
