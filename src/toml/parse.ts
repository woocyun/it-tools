import { parse, TomlError, type TomlTable } from 'smol-toml';

export type { TomlTable };

export type TomlIssue = {
  message: string;
  /** Counted from 1. */
  line: number;
  /** Counted from 1, in characters. */
  column: number;
};

export type TomlParseResult = { ok: true; table: TomlTable } | { ok: false; error: TomlIssue };

/**
 * Reads a TOML 1.0 document.
 *
 * Integers are read as `bigint`, so they keep every digit and stay apart from floats (`1` is `1n`, `1.0` is `1`).
 * Dates and times are `TomlDate`s (a `Date` whose `toISOString` gives the TOML text, such as `1979-05-27` for a local
 * date). Tables are plain objects, so keys that look like integers come first, in numeric order, whatever their order
 * in the text.
 */
export function parseToml(text: string): TomlParseResult {
  try {
    return { ok: true, table: parse(text, { integersAsBigInt: true }) };
  } catch (error) {
    if (!(error instanceof TomlError)) throw error;
    return { ok: false, error: { message: cleanMessage(error.message), line: error.line, column: error.column } };
  }
}

/** The library's message without its prefix and the excerpt of the document, as a sentence. */
function cleanMessage(message: string): string {
  const text = message.replace(/^Invalid TOML document: /, '').split('\n\n')[0].trim();
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}
