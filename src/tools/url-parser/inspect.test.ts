import { inspectUrl, parseQuery, type UrlParts } from './inspect';

function partsOf(input: string): UrlParts & { assumedScheme: boolean } {
  const inspection = inspectUrl(input);
  if (inspection.status !== 'parsed') throw new Error(`Expected "${input}" to parse, got: ${JSON.stringify(inspection)}`);
  return { ...inspection.parts, assumedScheme: inspection.assumedScheme };
}

describe('inspectUrl', () => {
  it('shows every part of a URL', () => {
    expect(partsOf('https://user:p%40ss@B%C3%BCcher.example:8443/a%20b/%C3%A9?q=1#frag%20ment')).toEqual({
      assumedScheme: false,
      href: 'https://user:p%40ss@xn--bcher-kva.example:8443/a%20b/%C3%A9?q=1#frag%20ment',
      scheme: 'https',
      username: { raw: 'user', decoded: 'user' },
      password: { raw: 'p%40ss', decoded: 'p@ss' },
      host: { type: 'domain', ascii: 'xn--bcher-kva.example', unicode: 'bücher.example' },
      port: { value: 8443, isDefault: false },
      path: { raw: '/a%20b/%C3%A9', decoded: '/a b/é' },
      query: 'q=1',
      params: [{ name: 'q', value: '1' }],
      fragment: { raw: 'frag%20ment', decoded: 'frag ment' },
      origin: 'https://xn--bcher-kva.example:8443',
    });
  });

  it('ignores whitespace around pasted text', () => {
    expect(partsOf('\n  https://example.com/x \t\n').href).toBe('https://example.com/x');
    expect(partsOf('\u00a0https://example.com/\u2003').href).toBe('https://example.com/');
  });

  it('assumes https for text without a scheme, and says so', () => {
    expect(partsOf('example.com/path')).toMatchObject({ assumedScheme: true, href: 'https://example.com/path' });
    expect(partsOf('//example.org/x')).toMatchObject({ assumedScheme: true, href: 'https://example.org/x' });
    expect(partsOf('192.0.2.1/x')).toMatchObject({ assumedScheme: true, href: 'https://192.0.2.1/x' });
    expect(partsOf('[2001:db8::1]:8443')).toMatchObject({ assumedScheme: true, href: 'https://[2001:db8::1]:8443/' });
    expect(partsOf('https://example.com').assumedScheme).toBe(false);
  });

  it('reads a host name and port as such, not as a scheme', () => {
    expect(partsOf('example.com:8080/x')).toMatchObject({ assumedScheme: true, href: 'https://example.com:8080/x' });
    expect(partsOf('localhost:8081')).toMatchObject({ assumedScheme: true, port: { value: 8081, isDefault: false } });
    expect(partsOf('example.com:')).toMatchObject({ assumedScheme: true, href: 'https://example.com/' });
    // Schemes without a dot are still schemes.
    expect(partsOf('tel:5550100')).toMatchObject({ assumedScheme: false, scheme: 'tel', path: { raw: '5550100' } });
  });

  it('marks the scheme default port as such', () => {
    expect(partsOf('https://example.com').port).toEqual({ value: 443, isDefault: true });
    expect(partsOf('https://example.com:443').port).toEqual({ value: 443, isDefault: true });
    expect(partsOf('ftp://example.com').port).toEqual({ value: 21, isDefault: true });
    expect(partsOf('ssh://example.com').port).toBeNull();
    expect(partsOf('ssh://example.com:2222').port).toEqual({ value: 2222, isDefault: false });
  });

  it('tells an empty query or fragment from a missing one', () => {
    expect(partsOf('https://example.com')).toMatchObject({ query: null, fragment: null, params: [] });
    expect(partsOf('https://example.com/?#')).toMatchObject({ query: '', fragment: { raw: '', decoded: '' }, params: [] });
  });

  it('describes hosts of each kind', () => {
    expect(partsOf('http://0xC0.0.2.1/').host).toEqual({ type: 'ipv4', ascii: '192.0.2.1', unicode: null });
    expect(partsOf('http://[2001:DB8:0::1]/').host).toEqual({ type: 'ipv6', ascii: '[2001:db8::1]', unicode: null });
    expect(partsOf('ssh://Example.com/').host).toEqual({ type: 'opaque', ascii: 'Example.com', unicode: null });
    expect(partsOf('file:///etc/hosts').host).toEqual({ type: 'empty', ascii: '', unicode: null });
    expect(partsOf('mailto:someone@example.com').host).toBeNull();
  });

  it('shows a host it cannot convert with certainty in Unicode only, in every part', () => {
    const parts = partsOf('https://مثال.example/');
    expect(parts.host).toEqual({ type: 'domain', ascii: null, unicode: 'مثال.example' });
    expect(parts.href).toBe('https://مثال.example/');
    expect(parts.origin).toBe('https://مثال.example');
  });

  it('gives a URL with an opaque origin no origin', () => {
    expect(partsOf('mailto:someone@example.com').origin).toBeNull();
    expect(partsOf('blob:https://example.org/1').origin).toBe('https://example.org');
  });

  it('treats unfinished input as incomplete', () => {
    for (const input of ['http', 'https', 'HTTPS:', 'https:/', 'https://']) {
      expect(inspectUrl(input)).toEqual({ status: 'incomplete', message: 'The URL has no host name yet.' });
    }
    expect(inspectUrl('https://user@')).toEqual({ status: 'incomplete', message: 'There is no host name after the @.' });
    expect(inspectUrl('https://[2001:db8::')).toEqual({
      status: 'incomplete',
      message: 'The IPv6 address has no closing ].',
    });
  });

  it('explains input that is not a URL', () => {
    expect(inspectUrl('https://example.com:70000')).toEqual({ status: 'invalid', message: 'The port 70000 is over 65535.' });
    expect(inspectUrl('https://[2001:db8::]x')).toEqual({
      status: 'invalid',
      message: 'Only a port can follow the ] of an IPv6 address.',
    });
    expect(inspectUrl('https://192.0.2.256')).toEqual({
      status: 'invalid',
      message: '192.0.2.256 is not an IPv4 address: 256 is over 255.',
    });
    expect(inspectUrl('not a url')).toEqual({
      status: 'invalid',
      message: 'A host name cannot contain a space. The text was read as an https URL, as it has no scheme.',
    });
    expect(inspectUrl('example.com:80x')).toEqual({ status: 'invalid', message: 'The port can only be digits, and "x" is not one.' });
  });

  it('is empty for blank input', () => {
    expect(inspectUrl('')).toEqual({ status: 'empty' });
    expect(inspectUrl(' \n ')).toEqual({ status: 'empty' });
  });
});

describe('parseQuery', () => {
  it('decodes names and values, in order, keeping repeated names', () => {
    expect(parseQuery('tag=a&tag=b+c&x=%E2%9C%93&tag=%2B')).toEqual([
      { name: 'tag', value: 'a' },
      { name: 'tag', value: 'b c' },
      { name: 'x', value: '✓' },
      { name: 'tag', value: '+' },
    ]);
  });

  it('reads a name without = as having an empty value, and splits at the first =', () => {
    expect(parseQuery('flag&a==b&=c')).toEqual([
      { name: 'flag', value: '' },
      { name: 'a', value: '=b' },
      { name: '', value: 'c' },
    ]);
  });

  it('skips empty pairs', () => {
    expect(parseQuery('&&a=1&&')).toEqual([{ name: 'a', value: '1' }]);
    expect(parseQuery('')).toEqual([]);
  });

  it('decodes as browsers do: bad escapes are kept, bad UTF-8 becomes U+FFFD', () => {
    expect(parseQuery('a=100%&b=%zz&c=%E9')).toEqual([
      { name: 'a', value: '100%' },
      { name: 'b', value: '%zz' },
      { name: 'c', value: '\ufffd' },
    ]);
  });

  // Node's URLSearchParams reads some truncated UTF-8 sequences as two
  // replacement characters where the Encoding Standard has one, so this
  // query has only well-formed escapes.
  it('agrees with URLSearchParams', () => {
    const query = 'a=1&b=x+y%20z&a=%F0%9F%98%80&&c&d=e=f&%zz=%C3%A9x&%2B=%26';
    expect(parseQuery(query).map(({ name, value }) => [name, value])).toEqual([...new URLSearchParams(query)]);
  });
});
