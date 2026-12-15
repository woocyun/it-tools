import { decodeHeader, encodeCredentials, EXAMPLE_URL } from './basic-auth';

describe('encodeCredentials', () => {
  it('matches the example in RFC 7617 section 2', () => {
    expect(encodeCredentials('Aladdin', 'open sesame')).toEqual({
      token: 'QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      value: 'Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      header: 'Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      curl: `curl -H 'Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==' ${EXAMPLE_URL}`,
      warnings: [],
    });
  });

  it('encodes non-ASCII credentials as UTF-8, as in RFC 7617 section 2.1', () => {
    expect(encodeCredentials('test', '123\u00a3').token).toBe('dGVzdDoxMjPCow==');
    expect(encodeCredentials('j\u00fcrgen', 'caf\u00e9 \u{1F375}').token).toBe('asO8cmdlbjpjYWbDqSDwn421');
  });

  it('encodes empty fields and keeps spaces', () => {
    expect(encodeCredentials('', '').token).toBe('Og==');
    expect(encodeCredentials(' demo ', '').token).toBe('IGRlbW8gOg==');
  });

  it('warns that a colon in the username is ambiguous, but not one in the password', () => {
    expect(encodeCredentials('demo:user', 'secret').warnings).toEqual([
      expect.stringContaining('The username contains a colon.'),
    ]);
    expect(encodeCredentials('demo', 'se:cr:et').warnings).toEqual([]);
  });

  it('warns about control characters', () => {
    expect(encodeCredentials('demo', 'line\nbreak').warnings).toEqual([expect.stringContaining('control characters')]);
    expect(encodeCredentials('tab\there', 'secret').warnings).toHaveLength(1);
    expect(encodeCredentials('del\u007f', 'secret').warnings).toHaveLength(1);
  });
});

describe('decodeHeader', () => {
  const aladdin = { ok: true, username: 'Aladdin', password: 'open sesame', charset: 'UTF-8' };

  it('reads the value, with or without the header name, in any case', () => {
    for (const input of [
      'Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      'basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      'BASIC   QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      'Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      'authorization:basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      'Proxy-Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
      '  Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==\n',
    ]) {
      expect(decodeHeader(input)).toEqual(aladdin);
    }
  });

  it('reads a token pasted alone', () => {
    expect(decodeHeader('QWxhZGRpbjpvcGVuIHNlc2FtZQ==')).toEqual(aladdin);
  });

  it('splits at the first colon', () => {
    expect(decodeHeader('Basic ZGVtbzpzZTpjcjpldA==')).toMatchObject({ username: 'demo', password: 'se:cr:et' });
    expect(decodeHeader('Basic Og==')).toMatchObject({ ok: true, username: '', password: '' });
  });

  it('reads non-ASCII credentials as UTF-8', () => {
    expect(decodeHeader('Basic dGVzdDoxMjPCow==')).toEqual({
      ok: true,
      username: 'test',
      password: '123\u00a3',
      charset: 'UTF-8',
    });
  });

  it('reads bytes that are not UTF-8 as ISO-8859-1', () => {
    // "test:123" followed by 0xa3, the pound sign in ISO-8859-1.
    expect(decodeHeader('Basic dGVzdDoxMjOj')).toEqual({
      ok: true,
      username: 'test',
      password: '123\u00a3',
      charset: 'ISO-8859-1',
    });
  });

  it('round-trips what it encodes', () => {
    for (const [username, password] of [
      ['Aladdin', 'open sesame'],
      ['j\u00fcrgen', 'caf\u00e9 \u{1F375}'],
      ['demo', ''],
    ]) {
      expect(decodeHeader(encodeCredentials(username, password).header)).toEqual({
        ok: true,
        username,
        password,
        charset: 'UTF-8',
      });
    }
  });

  it('explains what is wrong', () => {
    expect(decodeHeader('')).toEqual({ ok: false, error: 'Paste a header value such as "Basic dXNlcjpwYXNz".' });
    expect(decodeHeader('Authorization:')).toMatchObject({ ok: false });
    expect(decodeHeader('Basic')).toEqual({ ok: false, error: 'Add the Base64 credentials after Basic.' });
    expect(decodeHeader('Bearer abc.def.ghi')).toEqual({ ok: false, error: 'This is a Bearer header, not Basic.' });
    expect(decodeHeader('Basic not*base64')).toEqual({ ok: false, error: 'Not Base64: "*" at position 10.' });
    expect(decodeHeader(' Authorization: Basic ZGVtbzpzZTpjcjpldA==!')).toEqual({
      ok: false,
      error: 'Not Base64: "=" before the end at position 41.',
    });
    expect(decodeHeader('Basic ZGVtbw==')).toEqual({
      ok: false,
      error: 'The decoded text has no colon, so it holds no username and password.',
    });
  });
});
