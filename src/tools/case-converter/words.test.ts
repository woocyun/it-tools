import { splitWords } from './words';

describe('splitWords', () => {
  it('splits on spaces, punctuation and the separators of other cases', () => {
    expect(splitWords('hello world')).toEqual(['hello', 'world']);
    expect(splitWords('snake_case kebab-case dot.case path/case')).toEqual([
      'snake',
      'case',
      'kebab',
      'case',
      'dot',
      'case',
      'path',
      'case',
    ]);
    expect(splitWords('a+b=c, (d) [e] {f} $g #h @i *j ~k ^l `m` |n| "o" <p>')).toEqual(
      'abcdefghijklmnop'.split(''),
    );
  });

  it('drops leading, trailing and repeated separators', () => {
    expect(splitWords('  --foo__bar..  ')).toEqual(['foo', 'bar']);
    expect(splitWords('\tfoo\u00a0bar\u3000baz\u200Bqux')).toEqual(['foo', 'bar', 'baz', 'qux']);
  });

  it('treats line breaks as spaces', () => {
    expect(splitWords('foo\nbar\r\nbaz')).toEqual(['foo', 'bar', 'baz']);
  });

  it('finds no words in empty text or text without letters or digits', () => {
    expect(splitWords('')).toEqual([]);
    expect(splitWords('   ')).toEqual([]);
    expect(splitWords('-_./!?')).toEqual([]);
  });

  it('keeps the letters as typed', () => {
    expect(splitWords('Hello WORLD')).toEqual(['Hello', 'WORLD']);
  });

  it('starts a word at an uppercase letter after a lowercase one', () => {
    expect(splitWords('fooBar')).toEqual(['foo', 'Bar']);
    expect(splitWords('FooBarBaz')).toEqual(['Foo', 'Bar', 'Baz']);
    expect(splitWords('isATest')).toEqual(['is', 'A', 'Test']);
  });

  it('splits acronyms off at their last capital', () => {
    expect(splitWords('XMLHttpRequest')).toEqual(['XML', 'Http', 'Request']);
    expect(splitWords('parseHTML')).toEqual(['parse', 'HTML']);
    expect(splitWords('HTMLParser')).toEqual(['HTML', 'Parser']);
    expect(splitWords('CONSTANT_CASE')).toEqual(['CONSTANT', 'CASE']);
  });

  it('reads an acronym with a lowercase letter in it as two words', () => {
    // There is no way to tell `IPv4` from `IP` followed by `V4` by case alone.
    expect(splitWords('IPv4')).toEqual(['I', 'Pv4']);
    expect(splitWords('iOS')).toEqual(['i', 'OS']);
  });

  it('keeps digits with the word before them', () => {
    // Digits never start a word of their own. An uppercase letter after a digit starts one, unless the digits begin
    // the word: then they join the letters after them.
    expect(splitWords('version2Update')).toEqual(['version2', 'Update']);
    expect(splitWords('base64Encode')).toEqual(['base64', 'Encode']);
    expect(splitWords('HTML5Parser')).toEqual(['HTML5', 'Parser']);
    expect(splitWords('utf8 sha256sum')).toEqual(['utf8', 'sha256sum']);
    expect(splitWords('2fa 3d')).toEqual(['2fa', '3d']);
    expect(splitWords('enable2FA 3DModel')).toEqual(['enable2', 'FA', '3D', 'Model']);
    expect(splitWords('V2')).toEqual(['V2']);
    expect(splitWords('version 2')).toEqual(['version', '2']);
  });

  it('drops an apostrophe between letters without ending the word', () => {
    expect(splitWords("don't stop")).toEqual(['dont', 'stop']);
    expect(splitWords('it\u2019s')).toEqual(['its']);
    expect(splitWords("'quoted' rock 'n' roll")).toEqual(['quoted', 'rock', 'n', 'roll']);
  });

  it('splits letters outside ASCII by their case', () => {
    expect(splitWords('ÉcoleNormale')).toEqual(['École', 'Normale']);
    expect(splitWords('καλημέραΚόσμε')).toEqual(['καλημέρα', 'Κόσμε']);
    expect(splitWords('приветМир')).toEqual(['привет', 'Мир']);
    expect(splitWords('ŁódźŻółw')).toEqual(['Łódź', 'Żółw']);
    expect(splitWords('ǅungla')).toEqual(['ǅungla']);
  });

  it('keeps combining marks with the letter before them', () => {
    // E followed by a combining acute accent, the way some keyboards and file systems write É.
    expect(splitWords('ÉcoleNormale')).toEqual(['École', 'Normale']);
    expect(splitWords('ÉCOLE normale')).toEqual(['ÉCOLE', 'normale']);
    expect(splitWords('CAFÉBar')).toEqual(['CAFÉ', 'Bar']);
  });

  it('keeps characters without case in their word', () => {
    expect(splitWords('你好 世界')).toEqual(['你好', '世界']);
    expect(splitWords('foo中文')).toEqual(['foo中文']);
    expect(splitWords('中文Text')).toEqual(['中文', 'Text']);
    expect(splitWords('ship 🚀 it')).toEqual(['ship', '🚀', 'it']);
    expect(splitWords('🚀Launch')).toEqual(['🚀', 'Launch']);
  });

  it('does not break emoji written as several characters', () => {
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    const thumbsUp = '\u{1F44D}\u{1F3FD}';
    const flag = '\u{1F1EB}\u{1F1F7}';
    expect(splitWords(`${family} ${thumbsUp} ${flag}`)).toEqual([family, thumbsUp, flag]);
    expect(splitWords(`great${thumbsUp}`)).toEqual([`great${thumbsUp}`]);
  });
});
