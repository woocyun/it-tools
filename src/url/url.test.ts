import { parseUrl, serializeOrigin, serializePath, serializeUrl, type ParseFailure, type UrlRecord } from './url';

function urlOf(input: string): UrlRecord {
  const result = parseUrl(input);
  if (!result.ok) throw new Error(`Expected "${input}" to parse, got: ${result.error}`);
  return result.url;
}

function href(input: string): string {
  return serializeUrl(urlOf(input));
}

function failureOf(input: string): Omit<ParseFailure, 'ok'> {
  const result = parseUrl(input);
  if (result.ok) throw new Error(`Expected "${input}" to fail`);
  const { ok, ...failure } = result;
  return failure;
}

describe('parseUrl', () => {
  it('splits a URL into its parts', () => {
    const url = urlOf('HTTPS://user:pa%20ss@Example.com:8080/a/b?q=1&r=2#top');
    expect(url).toEqual({
      scheme: 'https',
      username: 'user',
      password: 'pa%20ss',
      host: { type: 'domain', ascii: 'example.com', certain: true, unicode: 'example.com' },
      port: 8080,
      path: ['a', 'b'],
      query: 'q=1&r=2',
      fragment: 'top',
    });
    expect(serializeOrigin(url)).toBe('https://example.com:8080');
  });

  it('drops a port that is the default for the scheme', () => {
    expect(urlOf('https://example.com:443/').port).toBeNull();
    expect(urlOf('http://example.com:0080/').port).toBeNull();
    expect(urlOf('https://example.com:80/').port).toBe(80);
    expect(href('ws://example.com:80')).toBe('ws://example.com/');
  });

  it('ignores surrounding spaces and control characters, and tabs and newlines anywhere', () => {
    expect(href(' \n https://exa\tmple.com/a\nb \u0000')).toBe('https://example.com/ab');
  });

  it('escapes each part with its own set of characters', () => {
    expect(href("https://example.com/a b/^`{}|é?q='a b'<>#f g<>`é")).toBe(
      "https://example.com/a%20b/%5E%60%7B%7D|%C3%A9?q=%27a%20b%27%3C%3E#f%20g%3C%3E%60%C3%A9",
    );
    expect(href("foo://example.com/?q='")).toBe("foo://example.com/?q='");
    expect(href('https://us er:p@ss@example.com')).toBe('https://us%20er:p%40ss@example.com/');
  });

  it('keeps escapes, even ones that are not valid', () => {
    expect(serializePath(urlOf('https://example.com/%zz/%C3%A9'))).toBe('/%zz/%C3%A9');
  });

  it('resolves dot segments, including escaped ones', () => {
    expect(href('https://example.com/a/b/../c/./d')).toBe('https://example.com/a/c/d');
    expect(href('https://example.com/a/%2e%2E/b/%2e')).toBe('https://example.com/b/');
    expect(href('https://example.com/../..')).toBe('https://example.com/');
  });

  it('reads backslashes as slashes in special URLs only', () => {
    expect(href('https:\\\\example.com\\a\\b')).toBe('https://example.com/a/b');
    expect(href('foo://example.com/a\\b')).toBe('foo://example.com/a\\b');
  });

  it('accepts any number of slashes after a special scheme', () => {
    expect(href('https:example.com')).toBe('https://example.com/');
    expect(href('https:///example.com')).toBe('https://example.com/');
  });

  it('distinguishes an empty query or fragment from none', () => {
    expect(urlOf('https://example.com').query).toBeNull();
    expect(urlOf('https://example.com?').query).toBe('');
    expect(urlOf('https://example.com#').fragment).toBe('');
    expect(href('https://example.com?#')).toBe('https://example.com/?#');
  });

  it('gives URLs with opaque paths no host', () => {
    const url = urlOf('mailto:someone@example.com?subject=Hi');
    expect(url.host).toBeNull();
    expect(url.path).toBe('someone@example.com');
    expect(serializeOrigin(url)).toBe('null');
    expect(href('mailto:a b ?x')).toBe('mailto:a b%20?x');
  });

  it('parses hosts of other schemes as opaque', () => {
    expect(urlOf('ssh://git@EXAMPLE.com:22/repo').host).toEqual({ type: 'opaque', value: 'EXAMPLE.com' });
    expect(urlOf('ssh://git@EXAMPLE.com:22/repo').port).toBe(22);
    expect(href('foo://')).toBe('foo://');
    expect(href('non-special:/.//p')).toBe('non-special:/.//p');
  });

  it('handles file URLs, drive letters and localhost', () => {
    expect(href('file:///C:/Users/x')).toBe('file:///C:/Users/x');
    expect(href('file:C|/x')).toBe('file:///C:/x');
    expect(href('file:/C|/../..')).toBe('file:///C:/');
    expect(href('file://LOCALHOST/x')).toBe('file:///x');
    expect(href('file://host/C|/x')).toBe('file://host/C:/x');
    expect(serializeOrigin(urlOf('file:///x'))).toBe('null');
  });

  it('gives a blob URL the origin of the URL inside it', () => {
    expect(serializeOrigin(urlOf('blob:https://example.org:8443/1234'))).toBe('https://example.org:8443');
    expect(serializeOrigin(urlOf('blob:ftp://example.org/1234'))).toBe('null');
  });

  it('writes the host in Unicode when asked', () => {
    const url = urlOf('https://xn--bcher-kva.example/');
    expect(serializeUrl(url)).toBe('https://xn--bcher-kva.example/');
    expect(serializeUrl(url, true)).toBe('https://bücher.example/');
    expect(serializeOrigin(url, true)).toBe('https://bücher.example');
  });

  describe('failures', () => {
    it('reports a missing scheme', () => {
      expect(failureOf('example.com/path')).toEqual({
        kind: 'missing-scheme',
        error: 'The URL does not start with a scheme.',
        atEnd: false,
      });
      expect(failureOf('//example.com').kind).toBe('missing-scheme');
      expect(failureOf('1http://example.com').kind).toBe('missing-scheme');
    });

    it('reports a missing host, and whether the input ended there', () => {
      expect(failureOf('https://')).toEqual({ kind: 'missing-host', error: 'The URL has no host name yet.', atEnd: true });
      expect(failureOf('https:')).toEqual({ kind: 'missing-host', error: 'The URL has no host name yet.', atEnd: true });
      expect(failureOf('https://user@')).toEqual({ kind: 'missing-host', error: 'There is no host name after the @.', atEnd: true });
      expect(failureOf('https://?q')).toEqual({ kind: 'missing-host', error: 'There is no host name before "?".', atEnd: false });
      expect(failureOf('https://:8080')).toEqual({
        kind: 'missing-host',
        error: 'There is no host name before the port.',
        atEnd: false,
      });
    });

    it('reports a bad port', () => {
      expect(failureOf('https://example.com:65536')).toEqual({
        kind: 'port',
        error: 'The port 65536 is over 65535.',
        atEnd: true,
      });
      expect(failureOf('https://example.com:12345678901234567890/')).toMatchObject({ kind: 'port' });
      expect(failureOf('https://example.com:8o/')).toEqual({
        kind: 'port',
        error: 'The port can only be digits, and "o" is not one.',
        atEnd: false,
      });
    });

    it('reports a bad host', () => {
      expect(failureOf('https://[2001:db8::1')).toEqual({
        kind: 'host',
        error: 'The IPv6 address has no closing ].',
        atEnd: true,
      });
      expect(failureOf('https://exa mple.com/')).toEqual({
        kind: 'host',
        error: 'A host name cannot contain a space.',
        atEnd: false,
      });
    });
  });

  // Node's URL follows the URL Standard. The parser must agree with it on
  // every combination below, apart from invalid Punycode, which Node accepts
  // and the standard does not.
  it('agrees with Node on a few thousand combinations of parts', () => {
    const schemes = ['http:', 'HTTPS:', 'file:', 'ftp:', 'ws:', 'foo:', 'mailto:', 'blob:', 'javascript:'];
    const authorities = [
      '',
      '/',
      '//',
      '///',
      '\\\\',
      '//example.com',
      '//EXAMPLE.com:443',
      '//user:pa:ss@example.com:8080',
      '//u@v@example.com',
      '//@example.com',
      '//example.com:',
      '//example.com:65536',
      '//example.com:8x',
      '//[2001:DB8::1]',
      '//[::ffff:192.0.2.1]:81',
      '//[::1',
      '//0xC0.0x00.02.1',
      '//192.0.2',
      '//1.2.3.4.5',
      '//foo.09',
      '//ex%61mple.com',
      '//ex ample.com',
      '//bücher.example',
      '//xn--bcher-kva.example',
      '//localhost',
      '//C|',
      '//e\u3002example',
      '//%ff.example',
      '//ex%2Fa',
    ];
    const paths = ['', '/', '/a/b/../c', '/%2e%2E/x', '/a b/é/%zz', '/C|/x', '\\x\\y', '/^`{}|', 'x y ?', '//double'];
    const tails = ['', '?', "?a=1&b=2+3%20&c&f=é'\"<>", '#', '#a b<é>`', '?q#f#g'];
    const disagreements: string[] = [];
    for (const scheme of schemes) {
      for (const authority of authorities) {
        for (const path of paths) {
          for (const tail of tails) {
            const input = scheme + authority + path + tail;
            let expected: string | null = null;
            try {
              const url = new URL(input);
              expected = [url.href, url.origin, url.pathname].join(' ');
            } catch {}
            const result = parseUrl(input);
            const actual = result.ok
              ? [serializeUrl(result.url), serializeOrigin(result.url), serializePath(result.url)].join(' ')
              : null;
            if (actual !== expected) disagreements.push(`${input}: ${actual} vs ${expected}`);
          }
        }
      }
    }
    expect(disagreements).toEqual([]);
  });
});
