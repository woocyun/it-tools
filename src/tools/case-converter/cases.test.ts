import { letterCases, toCase, wordCases, type CaseId } from './cases';

const WORD_CASE_IDS: CaseId[] = wordCases('').map((result) => result.id);

describe('wordCases', () => {
  it('writes the words in every case', () => {
    const values = Object.fromEntries(wordCases('XMLHttpRequest version2 update').map(({ id, value }) => [id, value]));
    expect(values).toEqual({
      sentence: 'Xml http request version2 update',
      title: 'Xml Http Request Version2 Update',
      none: 'xml http request version2 update',
      camel: 'xmlHttpRequestVersion2Update',
      pascal: 'XmlHttpRequestVersion2Update',
      snake: 'xml_http_request_version2_update',
      constant: 'XML_HTTP_REQUEST_VERSION2_UPDATE',
      kebab: 'xml-http-request-version2-update',
      cobol: 'XML-HTTP-REQUEST-VERSION2-UPDATE',
      train: 'Xml-Http-Request-Version2-Update',
      dot: 'xml.http.request.version2.update',
      path: 'xml/http/request/version2/update',
    });
  });

  it('names each case in its own style', () => {
    for (const { id, name } of wordCases('')) expect(toCase(name, id)).toBe(name);
  });

  it('converts from any case to any other', () => {
    for (const input of ['fooBarBaz', 'FooBarBaz', 'foo_bar_baz', 'FOO-BAR-BAZ', 'Foo bar baz', 'foo/bar.baz']) {
      expect(toCase(input, 'camel')).toBe('fooBarBaz');
      expect(toCase(input, 'kebab')).toBe('foo-bar-baz');
    }
  });

  it('capitalizes every word in Title Case, short ones too', () => {
    expect(toCase('the lord of the rings', 'title')).toBe('The Lord Of The Rings');
    expect(toCase('the lord of the rings', 'sentence')).toBe('The lord of the rings');
  });

  it('leaves a word that starts with a digit in lowercase where it would be capitalized', () => {
    expect(toCase('enable 2FA', 'camel')).toBe('enable2fa');
    expect(toCase('enable 2FA', 'title')).toBe('Enable 2fa');
  });

  it('drops punctuation', () => {
    expect(toCase("Hello, world! Don't panic.", 'snake')).toBe('hello_world_dont_panic');
  });

  it('converts letters outside ASCII', () => {
    expect(toCase('ÉcoleNormale supérieure', 'snake')).toBe('école_normale_supérieure');
    expect(toCase('école normale', 'pascal')).toBe('ÉcoleNormale');
    expect(toCase('привет мир', 'camel')).toBe('приветМир');
    expect(toCase('καλημέρα κόσμε', 'constant')).toBe('ΚΑΛΗΜΈΡΑ_ΚΌΣΜΕ');
  });

  it('ends a lowercase Greek word in a final sigma', () => {
    // Hermes, which runs the app, lowercases every capital sigma to the medial form. Inputs that already have
    // that form check the correction in any engine.
    expect(toCase('Κοσμοσ και', 'snake')).toBe('κοσμος_και');
    expect(toCase('κοσμοσ', 'title')).toBe('Κοσμος');
    expect(toCase('ΚΟΣΜΟΣ, σ!', 'lower')).toBe('κοσμος, σ!');
    expect(toCase('ΚΟΣΜΟΣ', 'inverted')).toBe('κοσμος');
  });

  it('passes characters without case through', () => {
    expect(toCase('你好 world', 'camel')).toBe('你好World');
    expect(toCase('ship 🚀 it', 'kebab')).toBe('ship-🚀-it');
    expect(toCase('ship 🚀 it', 'pascal')).toBe('Ship🚀It');
  });

  it('converts each line on its own and keeps the line breaks', () => {
    expect(toCase('first name\nlast name', 'camel')).toBe('firstName\nlastName');
    expect(toCase('first name\r\n\r\nlast name\n', 'snake')).toBe('first_name\r\n\r\nlast_name\n');
    expect(toCase('hello world\ngoodbye world', 'sentence')).toBe('Hello world\nGoodbye world');
    expect(toCase('  \n--', 'kebab')).toBe('\n');
  });

  it('gives empty results for empty text', () => {
    for (const { value } of [...wordCases(''), ...letterCases('')]) expect(value).toBe('');
  });

  it('gives the same result when its own result is converted again', () => {
    // Splitting a result into words again finds the same words, so the case does not drift.
    const inputs = [
      'XMLHttpRequest',
      'version2Update base64Encode HTML5Parser',
      'is a test',
      'enable 2FA',
      'point x',
      'ÉcoleNormale',
      'École normale',
      'привет мир',
      '你好 world',
      'world 你好',
      'ship 🚀 it',
      'first name\nlast name',
    ];
    for (const input of inputs) {
      for (const id of WORD_CASE_IDS) {
        const once = toCase(input, id);
        expect({ input, id, value: toCase(once, id) }).toEqual({ input, id, value: once });
      }
    }
  });

  it('reads one-letter words in a row back as an acronym', () => {
    // A known limit of joining words without separators: `aBC` could be `a`, `B`, `C` or `a`, `BC`.
    expect(toCase('a b c', 'camel')).toBe('aBC');
    expect(toCase('aBC', 'camel')).toBe('aBc');
  });
});

describe('letterCases', () => {
  it('changes only the letters', () => {
    const values = Object.fromEntries(letterCases("Hello, World! It's 2fa.").map(({ id, value }) => [id, value]));
    expect(values).toEqual({
      lower: "hello, world! it's 2fa.",
      upper: "HELLO, WORLD! IT'S 2FA.",
      alternating: "hElLo, WoRlD! iT's 2Fa.",
      inverted: "hELLO, wORLD! iT'S 2FA.",
    });
  });

  it('names each case in its own style', () => {
    expect(toCase('Alternating Case', 'alternating')).toBe('aLtErNaTiNg CaSe');
    expect(toCase('Inverted Case', 'inverted')).toBe('iNVERTED cASE');
  });

  it('keeps line breaks and characters without case', () => {
    expect(toCase('Straße\n你好 😀', 'upper')).toBe('STRASSE\n你好 😀');
    expect(toCase('ÉCOLE Привет', 'lower')).toBe('école привет');
    expect(toCase('École 你好 world', 'alternating')).toBe('éCoLe 你好 WoRlD');
    expect(toCase('École Привет', 'inverted')).toBe('éCOLE пРИВЕТ');
  });
});
