/**
 * A TOML value ready to print. Numbers and dates keep their text, and tables keep their keys in order, so nothing is
 * lost that a JavaScript value cannot hold, such as the digits of a 64-bit integer, `1.0` being a float or the order of
 * keys that look like numbers.
 */
export type TomlNode =
  | { type: 'string'; value: string }
  /** A decimal integer that fits in 64 bits, such as `-42`. */
  | { type: 'integer'; text: string }
  /** A TOML float, such as `1.0`, `6.02e23`, `inf` or `nan`. */
  | { type: 'float'; text: string }
  | { type: 'boolean'; value: boolean }
  /** A TOML offset or local date-time, date or time, such as `1979-05-27T07:32:00Z`. */
  | { type: 'datetime'; text: string }
  | { type: 'array'; items: TomlNode[] }
  | TomlTableNode;

/** `values[n]` is the value of `keys[n]`. Keys must not repeat. */
export type TomlTableNode = { type: 'table'; keys: string[]; values: TomlNode[] };

export type TomlPrintOptions = {
  /**
   * Writes tables of plain values that fit in `INLINE_TABLE_WIDTH` characters, empty ones included, as inline tables
   * (`point = { x = 1, y = 2 }`) instead of `[point]` sections. Tables in an array of tables stay `[[sections]]`.
   * Default false.
   */
  inlineSmallTables?: boolean;
  /**
   * Writes strings with line breaks as multi-line strings between `"""`, with the line breaks as they are.
   * Strings inside arrays and inline tables are always on one line. Default true.
   */
  multilineStrings?: boolean;
};

/** The longest inline table written when `inlineSmallTables` is on, from `{` to `}`. */
export const INLINE_TABLE_WIDTH = 60;
/** The longest array written on one line after a key; longer ones put each item on its own line. */
export const ARRAY_WIDTH = 80;

const BARE_KEY = /^[A-Za-z0-9_-]+$/;

/**
 * Prints a table as a TOML 1.0 document.
 *
 * In each table, keys with plain values, arrays and inline tables come first, as TOML requires, then its tables as
 * `[a.b]` sections and its arrays of tables (non-empty arrays whose items are all tables) as `[[a.b]]` sections, each in
 * the order of their keys. A section is left out when it has no values of its own but has sections below it, which
 * define it. Keys are bare when they are only ASCII letters, digits, `_` and `-`, and quoted otherwise.
 *
 * Strings must be well-formed UTF-16 (no lone surrogates): TOML cannot hold them, and they are written as escapes no
 * TOML parser accepts.
 */
export function printToml(root: TomlTableNode, { inlineSmallTables = false, multilineStrings = true }: TomlPrintOptions = {}): string {
  const blocks: string[] = [];

  function isPlain(value: TomlNode): boolean {
    if (value.type === 'array') return value.items.every(isPlain);
    return value.type !== 'table';
  }

  function writesInline(table: TomlTableNode): boolean {
    return inlineSmallTables && table.values.every(isPlain) && inlineValue(table).length <= INLINE_TABLE_WIDTH;
  }

  function writeTable(table: TomlTableNode, path: string, header: 'none' | 'table' | 'array') {
    const lines: string[] = [];
    const sections: (() => void)[] = [];
    table.keys.forEach((key, index) => {
      const value = table.values[index];
      const name = path === '' ? formatKey(key) : `${path}.${formatKey(key)}`;
      if (value.type === 'table' && !writesInline(value)) {
        sections.push(() => writeTable(value, name, 'table'));
      } else if (isArrayOfTables(value)) {
        sections.push(() => value.items.forEach((item) => writeTable(item as TomlTableNode, name, 'array')));
      } else {
        lines.push(`${formatKey(key)} = ${topValue(value)}`);
      }
    });
    if (header === 'array') blocks.push([`[[${path}]]`, ...lines].join('\n'));
    else if (header === 'table' && (lines.length > 0 || sections.length === 0)) blocks.push([`[${path}]`, ...lines].join('\n'));
    else if (lines.length > 0) blocks.push(lines.join('\n'));
    for (const section of sections) section();
  }

  /** A value after a key at the start of a line, which may take more than one line. */
  function topValue(value: TomlNode): string {
    if (value.type === 'string' && multilineStrings && value.value.includes('\n')) return multilineString(value.value);
    const text = inlineValue(value);
    if (value.type !== 'array' || value.items.length < 2 || text.length <= ARRAY_WIDTH) return text;
    return `[\n${value.items.map((item) => `  ${inlineValue(item)},\n`).join('')}]`;
  }

  writeTable(root, '', 'none');
  return blocks.length === 0 ? '' : `${blocks.join('\n\n')}\n`;
}

function isArrayOfTables(value: TomlNode): value is { type: 'array'; items: TomlNode[] } {
  return value.type === 'array' && value.items.length > 0 && value.items.every((item) => item.type === 'table');
}

/** A value on one line. */
function inlineValue(value: TomlNode): string {
  switch (value.type) {
    case 'string':
      return basicString(value.value);
    case 'integer':
    case 'float':
    case 'datetime':
      return value.text;
    case 'boolean':
      return value.value ? 'true' : 'false';
    case 'array':
      return value.items.length === 0 ? '[]' : `[${value.items.map(inlineValue).join(', ')}]`;
    case 'table':
      if (value.keys.length === 0) return '{}';
      return `{ ${value.keys.map((key, index) => `${formatKey(key)} = ${inlineValue(value.values[index])}`).join(', ')} }`;
  }
}

/** A key, bare when TOML allows it and quoted otherwise. */
export function formatKey(key: string): string {
  return BARE_KEY.test(key) ? key : basicString(key);
}

const SHORT_ESCAPES: Record<string, string> = {
  '"': '\\"',
  '\\': '\\\\',
  '\b': '\\b',
  '\t': '\\t',
  '\n': '\\n',
  '\f': '\\f',
  '\r': '\\r',
};

/** A control character, which TOML strings must escape (tab may stay as it is in multi-line strings). */
function isControl(code: number): boolean {
  return code < 0x20 || code === 0x7f;
}

function escapeCharacter(character: string): string {
  return SHORT_ESCAPES[character] ?? `\\u${character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
}

/** A string between double quotes, on one line. */
export function basicString(value: string): string {
  let out = '"';
  for (const character of value) {
    const code = character.charCodeAt(0);
    out += character === '"' || character === '\\' || isControl(code) ? escapeCharacter(character) : character;
  }
  return `${out}"`;
}

/**
 * A string between `"""`, starting on the next line. Line feeds and tabs are written as they are; carriage returns are
 * escaped, so a parser cannot change the line endings. A quote is escaped when it would make three in a row, and at the
 * very end, where it would run into the closing `"""`.
 */
export function multilineString(value: string): string {
  let out = '"""\n';
  let quotes = 0;
  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    const code = value.charCodeAt(index);
    if (character === '"') {
      if (quotes === 2 || index === value.length - 1) {
        out += '\\"';
        quotes = 0;
      } else {
        out += '"';
        quotes += 1;
      }
      continue;
    }
    quotes = 0;
    out += character === '\\' || (isControl(code) && character !== '\n' && character !== '\t') ? escapeCharacter(character) : character;
  }
  return `${out}"""`;
}
