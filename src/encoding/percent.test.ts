import { percentDecode, percentDecodeLenient, percentEncode } from './percent';

function decoded(input: string, plusAsSpace = false): string {
  const result = percentDecode(input, plusAsSpace);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function errorOf(input: string): string | null {
  const result = percentDecode(input);
  return result.ok ? null : result.error;
}

describe('percentEncode', () => {
  describe('component', () => {
    it('keeps letters, digits and the unreserved marks', () => {
      const unreserved = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
      expect(percentEncode(unreserved, 'component')).toBe(unreserved);
    });

    it('escapes every reserved character', () => {
      expect(percentEncode(":/?#[]@!$&'()*+,;=", 'component')).toBe(
        '%3A%2F%3F%23%5B%5D%40%21%24%26%27%28%29%2A%2B%2C%3B%3D',
      );
    });

    it('escapes spaces, percent signs and other ASCII', () => {
      expect(percentEncode('a b', 'component')).toBe('a%20b');
      expect(percentEncode('100%', 'component')).toBe('100%25');
      expect(percentEncode('%20', 'component')).toBe('%2520');
      expect(percentEncode('"<>\\^`{|}', 'component')).toBe('%22%3C%3E%5C%5E%60%7B%7C%7D');
      expect(percentEncode('line\r\n\tend\0', 'component')).toBe('line%0D%0A%09end%00');
    });

    it('escapes the UTF-8 bytes of non-ASCII text', () => {
      expect(percentEncode('é', 'component')).toBe('%C3%A9');
      expect(percentEncode('中', 'component')).toBe('%E4%B8%AD');
      expect(percentEncode('😀', 'component')).toBe('%F0%9F%98%80');
    });

    it('agrees with encodeURIComponent apart from the marks it leaves alone', () => {
      const text = 'name=Zoë & Søren/2 → "ok"? #1 😀';
      expect(percentEncode(text, 'component')).toBe(encodeURIComponent(text));
      expect(encodeURIComponent("!'()*")).toBe("!'()*");
      expect(percentEncode("!'()*", 'component')).toBe('%21%27%28%29%2A');
    });

    it('writes a lone surrogate as U+FFFD instead of failing', () => {
      expect(percentEncode('a\ud83db', 'component')).toBe('a%EF%BF%BDb');
    });

    it('writes spaces as plus signs when asked', () => {
      expect(percentEncode('a b+c', 'component', true)).toBe('a+b%2Bc');
      expect(percentEncode('a b+c', 'component', false)).toBe('a%20b%2Bc');
    });

    it('encodes the empty string as itself', () => {
      expect(percentEncode('', 'component')).toBe('');
    });
  });

  describe('url', () => {
    it('keeps the characters that structure a URL', () => {
      const url = "https://user@example.com:8080/a/b;c?x=1&y=2,3+4#frag!$'()*[]";
      expect(percentEncode(url, 'url')).toBe(url);
    });

    it('escapes spaces and non-ASCII text inside a URL', () => {
      expect(percentEncode('https://example.com/my file.txt?q=café au lait', 'url')).toBe(
        'https://example.com/my%20file.txt?q=caf%C3%A9%20au%20lait',
      );
    });

    it('keeps escapes that are already there', () => {
      expect(percentEncode('/a%20b/%e4%B8%ad', 'url')).toBe('/a%20b/%e4%B8%ad');
    });

    it('escapes a percent sign that does not start an escape', () => {
      expect(percentEncode('100% of 5%', 'url')).toBe('100%25%20of%205%25');
      expect(percentEncode('%zz %2', 'url')).toBe('%25zz%20%252');
    });

    it('does not change a URL it has already encoded', () => {
      const once = percentEncode('https://example.com/ä b?q=100% & more', 'url');
      expect(percentEncode(once, 'url')).toBe(once);
    });

    it('never writes spaces as plus signs', () => {
      expect(percentEncode('/a b', 'url', true)).toBe('/a%20b');
    });
  });
});

describe('percentDecode', () => {
  it('decodes escapes', () => {
    expect(decoded('a%20b')).toBe('a b');
    expect(decoded('%3A%2F%3F%23')).toBe(':/?#');
    expect(decoded('100%25')).toBe('100%');
  });

  it('reads hex digits in either case', () => {
    expect(decoded('%c3%a9%C3%A9%c3%A9')).toBe('ééé');
  });

  it('decodes multi-byte UTF-8', () => {
    expect(decoded('caf%C3%A9')).toBe('café');
    expect(decoded('%E4%B8%AD%E6%96%87')).toBe('中文');
    expect(decoded('%F0%9F%98%80')).toBe('😀');
  });

  it('passes through text that is not escaped', () => {
    expect(decoded('https://example.com/?q=中 文')).toBe('https://example.com/?q=中 文');
    expect(decoded('')).toBe('');
  });

  it('decodes only one level', () => {
    expect(decoded('%2520')).toBe('%20');
  });

  it('leaves a plus sign alone unless asked', () => {
    expect(decoded('a+b%2Bc')).toBe('a+b+c');
    expect(decoded('a+b%2Bc', true)).toBe('a b+c');
  });

  it('round-trips text in both scopes', () => {
    const text = 'key=a b&other=100%\n✓ naïve 😀 +~';
    expect(decoded(percentEncode(text, 'component'))).toBe(text);
    expect(decoded(percentEncode(text, 'component', true), true)).toBe(text);
    expect(decoded(percentEncode('/path with spaces/ä?q=1', 'url'))).toBe('/path with spaces/ä?q=1');
  });

  it('rejects a percent sign that is not an escape, with its position', () => {
    expect(errorOf('100%')).toBe(
      '"%" at position 4 is not an escape. A % is followed by two hex digits, and a % on its own is written %25.',
    );
    expect(errorOf('ab%2')).toBe(
      '"%2" at position 3 is not an escape. A % is followed by two hex digits, and a % on its own is written %25.',
    );
    expect(errorOf('%zz')).toBe(
      '"%zz" at position 1 is not an escape. A % is followed by two hex digits, and a % on its own is written %25.',
    );
    expect(errorOf('%20%😀x')).toBe(
      '"%😀x" at position 4 is not an escape. A % is followed by two hex digits, and a % on its own is written %25.',
    );
  });

  it('rejects escapes that are not UTF-8, naming the first bad byte', () => {
    const hint = 'The escapes may be in another encoding, such as Latin-1.';
    // é in Latin-1.
    expect(errorOf('caf%E9')).toBe(`%E9 at position 4 is not UTF-8. ${hint}`);
    // A valid character, then a byte that never appears in UTF-8.
    expect(errorOf('%E4%B8%AD%ff')).toBe(`%ff at position 10 is not UTF-8. ${hint}`);
    // A three-byte character cut short.
    expect(errorOf('%E4%B8')).toBe(`%E4 at position 1 is not UTF-8. ${hint}`);
    // A three-byte character split by plain text.
    expect(errorOf('%E4%B8x%AD')).toBe(`%E4 at position 1 is not UTF-8. ${hint}`);
    // An encoded surrogate and an overlong slash.
    expect(errorOf('%ED%A0%80')).toBe(`%ED at position 1 is not UTF-8. ${hint}`);
    expect(errorOf('%C0%AF')).toBe(`%C0 at position 1 is not UTF-8. ${hint}`);
  });
});

describe('percentDecodeLenient', () => {
  it('decodes escapes as UTF-8', () => {
    expect(percentDecodeLenient('caf%C3%A9%20au%20lait')).toBe('café au lait');
    expect(percentDecodeLenient('%F0%9F%98%80')).toBe('\u{1f600}');
  });

  it('keeps a percent sign that does not start an escape', () => {
    expect(percentDecodeLenient('100%')).toBe('100%');
    expect(percentDecodeLenient('%zz%2')).toBe('%zz%2');
    expect(percentDecodeLenient('%%41')).toBe('%A');
  });

  it('replaces bytes that are not UTF-8 with U+FFFD', () => {
    expect(percentDecodeLenient('caf%E9')).toBe('caf\ufffd');
    expect(percentDecodeLenient('%E4%B8x')).toBe('\ufffdx');
  });

  it('keeps text that is not escaped, including non-ASCII text', () => {
    expect(percentDecodeLenient('中 文')).toBe('中 文');
  });

  it('reads + as a space only when asked', () => {
    expect(percentDecodeLenient('a+b%2B')).toBe('a+b+');
    expect(percentDecodeLenient('a+b%2B', true)).toBe('a b+');
  });
});
