import { splitShellCommands, type ShellWord } from './split';

/** The words of each command, as text. */
function texts(input: string): string[][] {
  const result = splitShellCommands(input);
  if (!result.ok) throw new Error(result.message);
  return result.commands.map((command) => command.map((word) => word.text));
}

function words(input: string): ShellWord[] {
  const result = splitShellCommands(input);
  if (!result.ok) throw new Error(result.message);
  return result.commands.flat();
}

describe('splitShellCommands', () => {
  it('splits on spaces and tabs', () => {
    expect(texts('docker  run\t-d   nginx')).toEqual([['docker', 'run', '-d', 'nginx']]);
  });

  it('gives nothing for blank input and comments', () => {
    expect(texts('')).toEqual([]);
    expect(texts('  \n\n # only a comment\n')).toEqual([]);
  });

  it('removes single quotes and keeps everything inside them', () => {
    expect(texts(String.raw`echo 'a  b' 'x\y' '$HOME' ''`)).toEqual([['echo', 'a  b', String.raw`x\y`, '$HOME', '']]);
  });

  it('removes double quotes and the escapes the shell removes inside them', () => {
    expect(texts(String.raw`echo "a \"b\" \$c \\ \d" "it's"`)).toEqual([
      ['echo', String.raw`a "b" $c \ \d`, "it's"],
    ]);
    expect(texts('echo ""')).toEqual([['echo', '']]);
  });

  it('keeps the character after an unquoted backslash', () => {
    expect(texts(String.raw`echo a\ b \"c\" \$HOME \\`)).toEqual([['echo', 'a b', '"c"', '$HOME', '\\']]);
  });

  it('joins quoted and unquoted text in one word', () => {
    expect(texts(`-e FOO="a b"'c d'e`)).toEqual([['-e', 'FOO=a bc de']]);
  });

  it('joins lines ending in a backslash, outside and inside double quotes', () => {
    expect(texts('docker run \\\n  -p 80:80 \\\n  nginx')).toEqual([['docker', 'run', '-p', '80:80', 'nginx']]);
    expect(texts('echo "a\\\nb"')).toEqual([['echo', 'ab']]);
    expect(texts('docker run \\\r\n  nginx')).toEqual([['docker', 'run', 'nginx']]);
  });

  it('keeps a backslash and new line inside single quotes', () => {
    expect(texts("echo 'a\\\nb'")).toEqual([['echo', 'a\\\nb']]);
  });

  it('separates commands on new lines, ;, &&, ||, | and &', () => {
    expect(texts('a 1\nb 2; c 3 && d 4 || e 5 | f 6 & g 7')).toEqual([
      ['a', '1'],
      ['b', '2'],
      ['c', '3'],
      ['d', '4'],
      ['e', '5'],
      ['f', '6'],
      ['g', '7'],
    ]);
    expect(texts('a "x && y" \'p;q\' r\\&\\&s')).toEqual([['a', 'x && y', 'p;q', 'r&&s']]);
  });

  it('keeps & in redirections', () => {
    expect(texts('cmd 2>&1')).toEqual([['cmd', '2>&1']]);
  });

  it('skips comments only at the start of a word', () => {
    expect(texts('a b#c # comment\nd')).toEqual([['a', 'b#c'], ['d']]);
  });

  it('keeps variables as written, in their own parts', () => {
    const [word] = words('"$HOME/x"${PORT:-80}$1$?\'$LIT\'');
    expect(word.text).toBe('$HOME/x${PORT:-80}$1$?$LIT');
    expect(word.parts).toEqual([
      { kind: 'variable', text: '$HOME' },
      { kind: 'text', text: '/x' },
      { kind: 'variable', text: '${PORT:-80}' },
      { kind: 'variable', text: '$1' },
      { kind: 'variable', text: '$?' },
      { kind: 'text', text: '$LIT' },
    ]);
  });

  it('keeps command substitutions as written', () => {
    const [word] = words('$(pwd)/data:`date +%s`:$(echo "a )" (b))');
    expect(word.parts).toEqual([
      { kind: 'command', text: '$(pwd)' },
      { kind: 'text', text: '/data:' },
      { kind: 'command', text: '`date +%s`' },
      { kind: 'text', text: ':' },
      { kind: 'command', text: '$(echo "a )" (b))' },
    ]);
  });

  it('treats a $ that starts nothing as text', () => {
    expect(words('$ a$ "$"')[0].parts).toEqual([{ kind: 'text', text: '$' }]);
    expect(texts('$ docker run nginx')).toEqual([['$', 'docker', 'run', 'nginx']]);
  });

  it("understands $'...' escapes", () => {
    expect(texts(String.raw`echo $'a\tb\n\'c\' \x41\\'`)).toEqual([['echo', "a\tb\n'c' A\\"]]);
  });

  it('reports quotes and brackets that are not closed', () => {
    expect(splitShellCommands("echo 'abc")).toEqual({ ok: false, message: 'A single quote is not closed.', index: 5 });
    expect(splitShellCommands('echo "abc')).toEqual({ ok: false, message: 'A double quote is not closed.', index: 5 });
    expect(splitShellCommands('echo ${abc')).toMatchObject({ ok: false, message: 'A ${ is not closed.' });
    expect(splitShellCommands('echo $(abc')).toMatchObject({ ok: false, message: 'A $( is not closed.' });
    expect(splitShellCommands('echo `abc')).toMatchObject({ ok: false, message: 'A backquote is not closed.' });
  });
});
