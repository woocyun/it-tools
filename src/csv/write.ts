export type Delimiter = ',' | ';' | '\t';

export type LineEnding = '\r\n' | '\n';

export type WriteOptions = {
  delimiter: Delimiter;
  /** RFC 4180 uses CRLF. */
  lineEnding: LineEnding;
};

/**
 * Writes a field as RFC 4180 does: in double quotes when it holds the
 * delimiter, a double quote or a line break, with every double quote inside
 * written twice. Any other field is written as it is.
 */
export function quoteField(field: string, delimiter: Delimiter): string {
  if (!field.includes(delimiter) && !/["\r\n]/.test(field)) return field;
  return `"${field.replaceAll('"', '""')}"`;
}

/**
 * Writes rows as CSV, one record per row. Records are separated by the line
 * ending, and the last one has none after it.
 */
export function writeCsv(rows: readonly (readonly string[])[], { delimiter, lineEnding }: WriteOptions): string {
  return rows.map((row) => row.map((field) => quoteField(field, delimiter)).join(delimiter)).join(lineEnding);
}

/**
 * Whether a spreadsheet opening the CSV could read the field as a formula
 * rather than text: it starts with `=`, `+`, `-` or `@`, or with a tab or
 * carriage return, which some spreadsheets skip before looking for one.
 */
export function looksLikeFormula(field: string): boolean {
  return /^[=+\-@\t\r]/.test(field);
}

/**
 * Makes a spreadsheet show a field that looks like a formula as text, by
 * putting a single quote in front of it. The quote becomes part of the value.
 */
export function escapeFormula(field: string): string {
  return looksLikeFormula(field) ? `'${field}` : field;
}
