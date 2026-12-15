import type { TomlTable } from './parse';

/**
 * What `parseToml` loses about how a document was written, read again from its text.
 *
 * Tables from `parseToml` are plain objects, so keys that look like integers come first, in numeric order, whatever
 * their order in the text. Dates and times only keep milliseconds and give them back even when the text had none.
 */
export type TomlLayout = {
  /** The keys of a table (or inline table) from the parsed document, in the order the text first gives them. */
  keys(table: object): string[];
  /** A date or time from the parsed document as written in the text, such as `07:32:00` or `1979-05-27 07:32:00Z`. */
  dateText(date: Date): string | undefined;
};

/** The layout of an object as it is, for when the text is not at hand. */
export const plainLayout: TomlLayout = {
  keys: (table) => Object.keys(table),
  dateText: () => undefined,
};

/**
 * Reads the key order and date texts of a document that `parseToml` has already accepted, matching them to the
 * objects and dates of its result.
 *
 * It only skips over values, so it assumes the text is valid TOML. If the text and the result still do not match, the
 * plain layout is returned instead, so a mistake here never changes a value, only the order of keys.
 */
export function readLayout(text: string, root: TomlTable): TomlLayout {
  const order = new WeakMap<object, Set<string>>();
  const dates = new WeakMap<Date, string>();
  try {
    new Scanner(text, root, order, dates).document();
  } catch {
    return plainLayout;
  }
  return {
    keys(table) {
      const own = Object.keys(table);
      const seen = order.get(table);
      if (!seen) return own;
      const ordered = [...seen].filter((key) => Object.hasOwn(table, key));
      if (ordered.length === own.length) return ordered;
      const known = new Set(ordered);
      return [...ordered, ...own.filter((key) => !known.has(key))];
    },
    dateText: (date) => dates.get(date),
  };
}

class Mismatch extends Error {}

const SPACE = /[ \t]/;
const BARE_KEY = /[A-Za-z0-9_-]/;
const SCALAR_END = /[,\]}#\r\n]/;
const ESCAPES: Readonly<Record<string, string>> = {
  b: '\b',
  t: '\t',
  n: '\n',
  f: '\f',
  r: '\r',
  e: '\u001b',
  '"': '"',
  '\\': '\\',
};

class Scanner {
  private p = 0;
  /** How many `[[name]]` headers have opened an item of each array of tables so far. */
  private readonly opened = new Map<unknown[], number>();

  constructor(
    private readonly s: string,
    private readonly root: TomlTable,
    private readonly order: WeakMap<object, Set<string>>,
    private readonly dates: WeakMap<Date, string>,
  ) {}

  document() {
    let table: object = this.root;
    if (this.s.charCodeAt(0) === 0xfeff) this.p++;
    for (this.skipVoid(); this.p < this.s.length; this.skipVoid()) {
      if (this.s[this.p] === '[') {
        const isArray = this.s[this.p + 1] === '[';
        this.p += isArray ? 2 : 1;
        const key = this.key(']');
        if (isArray) this.expect(']');
        table = this.header(key, isArray);
      } else {
        const key = this.key('=');
        this.value(this.assign(table, key));
      }
    }
  }

  /** Records the keys of a header from the root and returns the table it opens. */
  private header(key: string[], isArray: boolean): object {
    let table: object = this.root;
    key.forEach((part, index) => {
      this.record(table, part);
      const next = (table as Record<string, unknown>)[part];
      if (Array.isArray(next)) {
        const count = index === key.length - 1 && isArray ? (this.opened.get(next) ?? 0) + 1 : this.opened.get(next);
        if (count === undefined) throw new Mismatch();
        this.opened.set(next, count);
        table = this.table(next[count - 1]);
      } else {
        table = this.table(next);
      }
    });
    return table;
  }

  /** Records the keys of a dotted key in a table and returns its value. */
  private assign(table: object, key: string[]): unknown {
    let value: unknown = table;
    for (const part of key) {
      const current = this.table(value);
      this.record(current, part);
      value = (current as Record<string, unknown>)[part];
    }
    return value;
  }

  private value(value: unknown) {
    this.skipSpace();
    const c = this.s[this.p];
    if (c === '"' || c === "'") {
      this.string(false);
    } else if (c === '[') {
      if (!Array.isArray(value)) throw new Mismatch();
      this.p++;
      for (let index = 0; ; index++) {
        this.skipVoid();
        if (this.s[this.p] === ']') break;
        this.value(value[index]);
        this.skipVoid();
        if (this.s[this.p] !== ',') break;
        this.p++;
      }
      this.expect(']');
    } else if (c === '{') {
      const table = this.table(value);
      this.p++;
      for (;;) {
        this.skipVoid();
        if (this.s[this.p] === '}') break;
        this.value(this.assign(table, this.key('=')));
        this.skipVoid();
        if (this.s[this.p] !== ',') break;
        this.p++;
      }
      this.expect('}');
    } else {
      const start = this.p;
      while (this.p < this.s.length && !SCALAR_END.test(this.s[this.p])) this.p++;
      if (this.p === start) throw new Mismatch();
      if (value instanceof Date) this.dates.set(value, this.s.slice(start, this.p).trim());
    }
  }

  /** A key, dotted or not, up to and past `end`. */
  private key(end: string): string[] {
    const parts: string[] = [];
    for (;;) {
      this.skipSpace();
      const c = this.s[this.p];
      if (c === '"' || c === "'") {
        parts.push(this.string(true));
      } else {
        const start = this.p;
        while (this.p < this.s.length && BARE_KEY.test(this.s[this.p])) this.p++;
        if (this.p === start) throw new Mismatch();
        parts.push(this.s.slice(start, this.p));
      }
      this.skipSpace();
      if (this.s[this.p] !== '.') break;
      this.p++;
    }
    this.expect(end);
    return parts;
  }

  /** Moves past a string. Decodes it only when asked, for keys, which are always on one line. */
  private string(decode: boolean): string {
    const quote = this.s[this.p];
    const triple = this.s.startsWith(quote.repeat(3), this.p);
    this.p += triple ? 3 : 1;
    let decoded = '';
    for (;;) {
      if (this.p >= this.s.length) throw new Mismatch();
      const c = this.s[this.p];
      if (c === '\\' && quote === '"') {
        if (decode) decoded += this.escape();
        else this.p += 2;
      } else if (c === quote && (!triple || this.s.startsWith(quote.repeat(3), this.p))) {
        if (!triple) {
          this.p++;
          return decoded;
        }
        // Up to two more quotes before the closing three belong to the string.
        let end = this.p + 3;
        while (end < this.p + 5 && this.s[end] === quote) end++;
        this.p = end;
        return decoded;
      } else {
        decoded += c;
        this.p++;
      }
    }
  }

  private escape(): string {
    const c = this.s[this.p + 1];
    const digits = c === 'x' ? 2 : c === 'u' ? 4 : c === 'U' ? 8 : 0;
    if (digits) {
      const hex = this.s.slice(this.p + 2, this.p + 2 + digits);
      if (!/^[0-9A-Fa-f]+$/.test(hex) || hex.length !== digits) throw new Mismatch();
      this.p += 2 + digits;
      return String.fromCodePoint(parseInt(hex, 16));
    }
    const text = ESCAPES[c];
    if (text === undefined) throw new Mismatch();
    this.p += 2;
    return text;
  }

  private table(value: unknown): object {
    if (typeof value !== 'object' || value === null || Array.isArray(value) || value instanceof Date) {
      throw new Mismatch();
    }
    return value;
  }

  private record(table: object, key: string) {
    if (!Object.hasOwn(table, key)) throw new Mismatch();
    const keys = this.order.get(table);
    if (keys) keys.add(key);
    else this.order.set(table, new Set([key]));
  }

  private expect(c: string) {
    if (this.s[this.p] !== c) throw new Mismatch();
    this.p++;
  }

  private skipSpace() {
    while (SPACE.test(this.s[this.p] ?? '')) this.p++;
  }

  /** Spaces, line breaks and comments. */
  private skipVoid() {
    for (;;) {
      const c = this.s[this.p];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
        this.p++;
      } else if (c === '#') {
        while (this.p < this.s.length && this.s[this.p] !== '\n') this.p++;
      } else {
        return;
      }
    }
  }
}
