import {
  bigquery,
  mariadb,
  mysql,
  plsql,
  postgresql,
  sql,
  sqlite,
  transactsql,
  type DialectOptions,
  type ParamTypes,
} from 'sql-formatter';

export type DialectId =
  | 'sql'
  | 'postgresql'
  | 'mysql'
  | 'mariadb'
  | 'sqlite'
  | 'transactsql'
  | 'bigquery'
  | 'plsql';

/** How the minifier finds the literals and comments it must leave alone, matching how the formatter reads them. */
export type LexRules = {
  /** Single-quoted strings: a backslash escapes the next character (only after these prefixes, if given). */
  singleBackslash: boolean | readonly string[];
  /** Single-quoted strings after these prefixes take no escapes at all. */
  singleRaw: readonly string[];
  /** Double quotes: a backslash escapes the next character. */
  doubleBackslash: boolean;
  /** Double-quoted strings after these prefixes take no escapes at all. */
  doubleRaw: readonly string[];
  /** Doubled quotes stand for one quote inside single- and double-quoted text. */
  doubledQuotes: boolean;
  backticks: boolean;
  brackets: boolean;
  braces: boolean;
  dollarQuotes: boolean;
  tripleQuotes: boolean;
  qQuotes: boolean;
  hashComments: boolean;
  nestedComments: boolean;
};

export type Dialect = {
  id: DialectId;
  label: string;
  formatter: DialectOptions;
  /** The dialect's own parameter forms, plus the common ones that do not clash with its syntax. */
  paramTypes: ParamTypes;
  /** The parameter forms kept as written, for the screen. */
  parameters: string;
  lex: LexRules;
};

const PLAIN: LexRules = {
  singleBackslash: false,
  singleRaw: [],
  doubleBackslash: false,
  doubleRaw: [],
  doubledQuotes: true,
  backticks: false,
  brackets: false,
  braces: false,
  dollarQuotes: false,
  tripleQuotes: false,
  qQuotes: false,
  hashComments: false,
  nestedComments: false,
};

/** Adds parameter forms to a dialect's own, keeping every form it already has. */
function withParams(formatter: DialectOptions, extra: ParamTypes): ParamTypes {
  const own = formatter.tokenizerOptions.paramTypes ?? {};
  const merge = <T>(a: T[] | undefined, b: T[] | undefined) => [...new Set([...(a ?? []), ...(b ?? [])])];
  return {
    positional: Boolean(own.positional || extra.positional),
    numbered: merge(own.numbered, extra.numbered),
    named: merge(own.named, extra.named),
    quoted: merge(own.quoted, extra.quoted),
    custom: [...(own.custom ?? []), ...(extra.custom ?? [])],
  };
}

export const DIALECTS: readonly Dialect[] = [
  {
    id: 'sql',
    label: 'Standard SQL',
    formatter: sql,
    paramTypes: withParams(sql, { positional: true, numbered: ['$'], named: [':', '@'] }),
    parameters: '?, $1, :name, @name',
    lex: { ...PLAIN, singleBackslash: true, singleRaw: ['X'], backticks: true },
  },
  {
    id: 'postgresql',
    label: 'PostgreSQL',
    formatter: postgresql,
    // A colon form would split array slices such as arr[1:n]; :name is kept as written anyway.
    paramTypes: withParams(postgresql, { positional: true, named: ['@'] }),
    parameters: '$1, ?, :name, @name',
    lex: { ...PLAIN, singleBackslash: ['E'], singleRaw: ['B', 'X'], dollarQuotes: true, nestedComments: true },
  },
  {
    id: 'mysql',
    label: 'MySQL',
    formatter: mysql,
    paramTypes: withParams(mysql, { positional: true, numbered: ['$'], named: [':'] }),
    parameters: '?, $1, :name, @variable',
    lex: {
      ...PLAIN,
      singleBackslash: true,
      singleRaw: ['B', 'X'],
      doubleBackslash: true,
      backticks: true,
      hashComments: true,
    },
  },
  {
    id: 'mariadb',
    label: 'MariaDB',
    formatter: mariadb,
    paramTypes: withParams(mariadb, { positional: true, numbered: ['$'], named: [':'] }),
    parameters: '?, $1, :name, @variable',
    lex: {
      ...PLAIN,
      singleBackslash: true,
      singleRaw: ['B', 'X'],
      doubleBackslash: true,
      backticks: true,
      hashComments: true,
    },
  },
  {
    id: 'sqlite',
    label: 'SQLite',
    formatter: sqlite,
    paramTypes: withParams(sqlite, { positional: true, numbered: ['$'] }),
    parameters: '?, ?1, $1, :name, @name, $name',
    lex: { ...PLAIN, singleRaw: ['X'], backticks: true, brackets: true },
  },
  {
    id: 'transactsql',
    label: 'SQL Server (T-SQL)',
    formatter: transactsql,
    // A colon form would split static calls such as geography::Point.
    paramTypes: withParams(transactsql, { positional: true, numbered: ['$'] }),
    parameters: '@name, ?, $1',
    lex: { ...PLAIN, brackets: true, braces: true, nestedComments: true },
  },
  {
    id: 'bigquery',
    label: 'BigQuery',
    formatter: bigquery,
    paramTypes: withParams(bigquery, { positional: true, numbered: ['$'], named: [':'] }),
    parameters: '@name, ?, $1, :name',
    lex: {
      ...PLAIN,
      singleBackslash: true,
      singleRaw: ['R', 'B', 'RB', 'BR'],
      doubleBackslash: true,
      doubleRaw: ['R', 'B', 'RB', 'BR'],
      doubledQuotes: false,
      backticks: true,
      tripleQuotes: true,
      hashComments: true,
    },
  },
  {
    id: 'plsql',
    label: 'Oracle PL/SQL',
    formatter: plsql,
    // An at-sign form would split database links such as emp@remote.
    paramTypes: withParams(plsql, { positional: true }),
    parameters: ':name, :1, ?',
    lex: { ...PLAIN, qQuotes: true },
  },
];

export function dialectById(id: DialectId): Dialect {
  const dialect = DIALECTS.find((candidate) => candidate.id === id);
  if (!dialect) throw new Error(`Unknown dialect ${id}`);
  return dialect;
}
