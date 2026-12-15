import { DIALECTS, dialectById, type DialectId } from './dialects';
import { keepAsWritten, minifySql, splitSql } from './minify';
import { describeError, formatSql, problemText, type SqlOptions } from './sql-prettify';

const DEFAULTS: SqlOptions = {
  dialect: 'sql',
  indent: '2',
  keywordCase: 'preserve',
  minify: false,
  removeComments: false,
};

function format(input: string, options: Partial<SqlOptions> = {}): string {
  const result = formatSql(input, { ...DEFAULTS, ...options });
  if (result.kind !== 'ok') throw new Error(`Expected a result, got ${JSON.stringify(result)}`);
  return result.output;
}

/** Every piece is in the output exactly as written. */
function expectKept(output: string, pieces: string[]) {
  for (const piece of pieces) expect(output).toContain(piece);
}

describe('formatSql', () => {
  it('is empty for blank input', () => {
    expect(formatSql('  \n ', DEFAULTS)).toEqual({ kind: 'empty' });
  });

  it('puts clauses on their own lines and indents their contents', () => {
    expect(format('select a, b from t where a = 1 and b = 2')).toBe(
      ['select', '  a,', '  b', 'from', '  t', 'where', '  a = 1', '  and b = 2'].join('\n'),
    );
  });

  it('indents by 4 spaces or a tab', () => {
    expect(format('select a from t', { indent: '4' })).toBe('select\n    a\nfrom\n    t');
    expect(format('select a from t', { indent: 'tab' })).toBe('select\n\ta\nfrom\n\tt');
  });

  it('changes the case of keywords and data types only', () => {
    const input = "select Name, 'select me', \"from\" from People where cast(x as int) > 1";
    expect(format(input, { keywordCase: 'upper' })).toBe(
      [
        'SELECT',
        '  Name,',
        "  'select me',",
        '  "from"',
        'FROM',
        '  People',
        'WHERE',
        '  cast(x AS INT) > 1',
      ].join('\n'),
    );
    expect(format('SELECT A FROM T WHERE X IS NOT NULL', { keywordCase: 'lower' })).toBe(
      'select\n  A\nfrom\n  T\nwhere\n  X is not null',
    );
    expect(format('SeLeCt a FrOm t')).toBe('SeLeCt\n  a\nFrOm\n  t');
  });

  it('keeps statements separate', () => {
    expect(format('select 1; select 2;insert into t values (1)')).toBe(
      ['select', '  1;', '', 'select', '  2;', '', 'insert into', '  t', 'values', '  (1)'].join('\n'),
    );
  });

  it('keeps comments as written', () => {
    const output = format('select a -- the a column\n, /* why\n  not */ b from t');
    expectKept(output, ['-- the a column', '/* why\n  not */']);
    // A comment on its own lines is moved to the new indent, but its text is kept, spaces included.
    expect(format('select a,\n/*\n   *  kept\n     as is\n*/\nb from t')).toBe(
      'select\n  a,\n  /*\n   *  kept\n     as is\n*/\n  b\nfrom\n  t',
    );
    expect(format('-- header\nselect 1', { dialect: 'mysql' })).toBe('-- header\nselect\n  1');
    expectKept(format('select a # note\nfrom t', { dialect: 'mysql' }), ['# note']);
  });

  it('keeps every kind of string and quoted name byte for byte', () => {
    const literals = [
      "'it''s'",
      "'  two  spaces  '",
      "'line\nbreak'",
      "'tab\there'",
      "'--not a comment'",
      "'/* nor this */'",
      "'café \u{1f600}'",
      '"Quoted ""Name"""',
      '"MixedCase"',
    ];
    const output = format(`select ${literals.join(', ')} from t`);
    expectKept(output, literals);
  });

  it('keeps parameters as written in every dialect', () => {
    const cases: [DialectId, string[]][] = [
      ['sql', ['?', '$1', ':name', '@name']],
      ['postgresql', ['$1', '$12', '?', ':name', '@name']],
      ['mysql', ['?', '$1', ':name', '@name', '@@session.sql_mode']],
      ['mariadb', ['?', '$1', ':name', '@name']],
      ['sqlite', ['?', '?1', '$1', ':name', '@name', '$name']],
      ['transactsql', ['@name', '@@ROWCOUNT', '?', '$1']],
      ['bigquery', ['@name', '@@dataset_id', '?', '$1', ':name']],
      ['plsql', [':name', ':1', '?']],
    ];
    for (const [dialect, params] of cases) {
      const output = format(`select ${params.map((param) => `${param} as p`).join(', ')} from t`, { dialect });
      for (const param of params) expect(output).toMatch(new RegExp(`(^|\\s)${escape(param)} as p`, 'm'));
    }
  });

  it('formats PostgreSQL', () => {
    const input =
      "select a::int, b->>'k', c @> d, e[1:n], E'it\\'s', $$ keep  this $$, $fn$ a $$ b $fn$, U&'d\\0061t' " +
      'from t where x = $1 and y = any(:list)';
    const output = format(input, { dialect: 'postgresql' });
    expectKept(output, [
      'a::int',
      "b ->> 'k'",
      'c @> d',
      'e[1:n]',
      "E'it\\'s'",
      '$$ keep  this $$',
      '$fn$ a $$ b $fn$',
      "U&'d\\0061t'",
      'x = $1',
      ':list',
    ]);
    const fn = 'create function f() returns int as $body$\nbegin\n  return 1;\nend;\n$body$ language plpgsql';
    expectKept(format(fn, { dialect: 'postgresql' }), ['$body$\nbegin\n  return 1;\nend;\n$body$']);
  });

  it('formats MySQL and MariaDB', () => {
    for (const dialect of ['mysql', 'mariadb'] as const) {
      const output = format(
        'select `a``b`, "dq \\" x", \'s\\\'q\', @v := 1, x\'ff\', a <=> b from t limit 10 # end',
        { dialect },
      );
      expectKept(output, ['`a``b`', '"dq \\" x"', "'s\\'q'", '@v := 1', "x'ff'", 'a <=> b', '# end']);
    }
  });

  it('formats SQLite', () => {
    const output = format('select [a b], `c`, "d" from t where e glob ?1 and f = :g', { dialect: 'sqlite' });
    expectKept(output, ['[a b]', '`c`', '"d"', 'glob ?1', ':g']);
  });

  it('formats SQL Server', () => {
    const output = format(
      "select top 10 [a]]b], N'x', @p, #tmp.id, geography::Point(1, 2, 4326) from ##g where @@ROWCOUNT > 0",
      { dialect: 'transactsql' },
    );
    expectKept(output, ['top 10 [a]]b]', "N'x'", '@p', '#tmp.id', 'geography::Point', '##g', '@@ROWCOUNT']);
  });

  it('formats BigQuery', () => {
    const output = format(
      "select r'\\d+', b'x', '''tri ' ple''', \"\"\"t\"\"\", `p.d.t`, struct(1 as a), @p from `p.d.t`",
      { dialect: 'bigquery' },
    );
    expectKept(output, ["r'\\d+'", "b'x'", "'''tri ' ple'''", '"""t"""', '`p.d.t`', 'struct(1 as a)', '@p']);
  });

  it('formats Oracle PL/SQL', () => {
    const output = format("select q'[it's]', nq'{x}', :new_id from emp@remote where rownum <= :1", {
      dialect: 'plsql',
    });
    expectKept(output, ["q'[it's]'", "nq'{x}'", ':new_id', 'emp@remote', ':1']);
  });

  it('formats every dialect without changing anything but whitespace', () => {
    const query = "select a, 'b  c' from t where d = 1 -- note\norder by a";
    for (const dialect of DIALECTS) {
      const output = format(query, { dialect: dialect.id });
      expect(squeeze(output)).toBe(squeeze(query));
    }
  });

  it('reports where unreadable input goes wrong', () => {
    expect(formatSql('select a\nfrom ) t', DEFAULTS)).toEqual({
      kind: 'error',
      error: { message: 'Did not expect ")" here.', line: 2, column: 6 },
    });
    expect(formatSql('select a,\n  (b', DEFAULTS)).toEqual({
      kind: 'error',
      error: { message: 'The SQL ends too soon.', line: 2, column: 5 },
    });
    expect(formatSql("select 'open", DEFAULTS)).toEqual({
      kind: 'error',
      error: { message: 'Cannot read the text starting "\'open".', line: 1, column: 8 },
    });
    // Each dialect only reads its own syntax: backticks do not quote names in PostgreSQL.
    expect(formatSql('select `a` from t', { ...DEFAULTS, dialect: 'postgresql' })).toEqual({
      kind: 'error',
      error: { message: 'Cannot read the text starting "`a` from t".', line: 1, column: 8 },
    });
  });

  it('describes other errors in one line', () => {
    expect(describeError(new Error('Something broke\nwith details'))).toEqual({
      message: 'Something broke',
      line: null,
      column: null,
    });
    expect(problemText({ message: 'Oops.', line: 3, column: 7 })).toBe('Line 3, column 7: Oops.');
    expect(problemText({ message: 'Oops.', line: null, column: null })).toBe('Oops.');
  });
});

describe('minify', () => {
  it('puts each statement on one line', () => {
    expect(format('select a, b\nfrom t\nwhere (a = 1 or b = 2);\n\nselect 2', { minify: true })).toBe(
      'select a,b from t where (a = 1 or b = 2);\nselect 2',
    );
  });

  it('keeps literals and comments unless asked to remove comments', () => {
    const input = "select 'a  b', \"c  d\" /* keep\n me */ from t -- end\nwhere x = 1";
    expect(format(input, { minify: true })).toBe(
      "select 'a  b',\"c  d\" /* keep\n me */ from t -- end\nwhere x = 1",
    );
    expect(format(input, { minify: true, removeComments: true })).toBe(
      "select 'a  b',\"c  d\" from t where x = 1",
    );
  });

  it('keeps hints when removing comments', () => {
    expect(
      format('select /*+ INDEX(t i) */ a -- plain\nfrom t', { minify: true, removeComments: true, dialect: 'plsql' }),
    ).toBe('select /*+ INDEX(t i) */ a from t');
    expect(
      format('select /*!40001 SQL_NO_CACHE */ a /* plain */ from t', {
        minify: true,
        removeComments: true,
        dialect: 'mysql',
      }),
    ).toBe('select /*!40001 SQL_NO_CACHE */ a from t');
  });

  it('never joins adjacent strings or signs', () => {
    expect(format("select 'a' 'b', 1 - -1 from t", { minify: true })).toBe("select 'a' 'b',1 - -1 from t");
  });

  it('formats back to the same result in every dialect', () => {
    const queries: [DialectId, string][] = [
      ['sql', "select a, 'x  y' from t -- c\nwhere b in (1, 2); select \"q  r\" from u"],
      ['postgresql', "select $$ a  ;  b $$, E'x\\'  y', a::int from t /* a /* nested */ c */ where c = $1"],
      ['mysql', "select `a  b`, \"c\\\"  d\", 'e\\'  f' from t # hash\nwhere g = ?"],
      ['mariadb', "select 'a''  b' from t where c = :d"],
      ['sqlite', "select [a  b], `c  d` from t where e = ?1"],
      ['transactsql', "select [a]]  b], N'c  d' from t /* a /* b */ c */ where @p = 1"],
      ['bigquery', "select '''a  ' b''', \"\"\"c  d\"\"\", r'e\\  f' from `p.d.t` # c\nwhere x = @p"],
      ['plsql', "select q'[a  ' b]', q'!c  d!' from t where x = :1"],
    ];
    for (const [dialect, query] of queries) {
      const pretty = format(query, { dialect });
      const minified = format(query, { dialect, minify: true });
      expect(format(minified, { dialect })).toBe(pretty);
    }
  });
});

describe('keepAsWritten', () => {
  const rules = dialectById('sql').lex;

  it('puts comments back and refuses a changed literal', () => {
    expect(keepAsWritten("/* a\n  b */ 'x'", "/* a\nb */\n'x'", rules)).toBe("/* a\n  b */\n'x'");
    expect(keepAsWritten("'a  b'", "'a b'", rules)).toBeNull();
    expect(keepAsWritten("'a' -- c", "'a'", rules)).toBeNull();
  });
});

describe('splitSql', () => {
  it('finds literals by the rules of each dialect', () => {
    const literals = (text: string, dialect: DialectId) =>
      splitSql(text, dialectById(dialect).lex)
        .filter((piece) => piece.kind === 'literal')
        .map((piece) => piece.text);
    expect(literals("'a\\' b'", 'sqlite')).toEqual(["'a\\'", "'"]);
    expect(literals("'a\\' b'", 'mysql')).toEqual(["'a\\' b'"]);
    expect(literals("e'a\\' b' 'c\\'", 'postgresql')).toEqual(["'a\\' b'", "'c\\'"]);
    expect(literals("r'a\\' b'", 'bigquery')).toEqual(["'a\\'", "'"]);
    expect(literals('a$b$c $t$ x $t$', 'postgresql')).toEqual(['$t$ x $t$']);
    expect(literals('[a]]b] x[1]', 'transactsql')).toEqual(['[a]]b]', '[1]']);
    expect(literals("q'<a'b>' x", 'plsql')).toEqual(["'<a'b>'"]);
    expect(literals("'open", 'sql')).toEqual(["'open"]);
  });

  it('reads # as a comment only where it is one', () => {
    const comments = (text: string, dialect: DialectId) =>
      splitSql(text, dialectById(dialect).lex)
        .filter((piece) => piece.kind === 'comment')
        .map((piece) => piece.text);
    expect(comments('a # b\nc', 'mysql')).toEqual(['# b']);
    expect(comments('a#b', 'mysql')).toEqual(['#b']);
    expect(comments('#tmp # b', 'transactsql')).toEqual([]);
  });

  it('leaves the text as it was when put back together', () => {
    const text = "select 'a', \"b\" -- c\n/* d */ from t";
    expect(
      splitSql(text, dialectById('sql').lex)
        .map((piece) => piece.text)
        .join(''),
    ).toBe(text);
    expect(minifySql('', { rules: dialectById('sql').lex, removeComments: false })).toBe('');
  });
});

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The text with all whitespace outside quotes removed, for comparing layouts. */
function squeeze(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/ ?([,()]) ?/g, '$1').trim();
}
