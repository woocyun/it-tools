import { bytesToBase64 } from '@/encoding/base64';
import { utf8Encode } from '@/encoding/utf8';

import { formatDuration, formatLocalTime, parseJwt, validityAt, type DecodedPart, type JwtResult } from './jwt';

/** The example token of RFC 7519, section 3.1. Its header and payload have CRLF line breaks in them. */
const RFC_TOKEN =
  'eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9' +
  '.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ' +
  '.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWfFEjXk';

/** The unsecured example of RFC 7519, section 6.1: the same claims, `alg` of `none` and no signature. */
const RFC_UNSECURED =
  'eyJhbGciOiJub25lIn0' +
  '.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.';

/** The header of RFC 7516, appendix A.2, with made-up parts after it. */
const ENCRYPTED = 'eyJhbGciOiJSU0ExXzUiLCJlbmMiOiJBMTI4Q0JDLUhTMjU2In0.a2V5.aXY.Y2lwaGVydGV4dA.dGFn';

function encode(text: string): string {
  return bytesToBase64(utf8Encode(text), { urlSafe: true, padding: false });
}

/** A made-up token with the given header and payload JSON, and a fake signature. */
function token(header: string, payload: string, signature = 'c2lnbmF0dXJl'): string {
  return `${encode(header)}.${encode(payload)}.${signature}`;
}

function signed(input: string): Extract<JwtResult, { kind: 'signed' }> {
  const result = parseJwt(input);
  if (result?.kind !== 'signed') throw new Error(`Expected a signed token, got ${JSON.stringify(result)}`);
  return result;
}

function errorOf(input: string): string | undefined {
  const result = parseJwt(input);
  return result?.kind === 'error' ? result.message : undefined;
}

function claim(part: DecodedPart, name: string) {
  return part.claims.find((each) => each.name === name);
}

describe('parseJwt', () => {
  it('finds nothing in blank text', () => {
    expect(parseJwt('')).toBeNull();
    expect(parseJwt(' \n\t ')).toBeNull();
    expect(parseJwt('Bearer ')).toBeNull();
  });

  it('reads the example token of RFC 7519', () => {
    const result = signed(RFC_TOKEN);
    expect(result.algorithm).toBe('HS256');
    expect(result.signature).toBe('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWfFEjXk');
    expect(result.header.claims).toEqual([
      { name: 'typ', label: 'Type', value: 'JWT', type: 'string', time: null },
      { name: 'alg', label: 'Algorithm', value: 'HS256', type: 'string', time: null },
    ]);
    expect(result.payload.claims).toEqual([
      { name: 'iss', label: 'Issuer', value: 'joe', type: 'string', time: null },
      { name: 'exp', label: 'Expires', value: '1300819380', type: 'number', time: { ok: true, seconds: 1300819380 } },
      { name: 'http://example.com/is_root', label: null, value: 'true', type: 'boolean', time: null },
    ]);
    expect(result.header.json).toBe('{\n  "typ": "JWT",\n  "alg": "HS256"\n}');
    expect(result.payload.json).toBe(
      '{\n  "iss": "joe",\n  "exp": 1300819380,\n  "http://example.com/is_root": true\n}',
    );
  });

  it('labels every registered claim and common header parameter', () => {
    const result = signed(
      token(
        '{"alg":"RS256","typ":"JWT","kid":"key-1","cty":"JWT"}',
        '{"iss":"a","sub":"b","aud":"c","exp":1,"nbf":2,"iat":3,"jti":"d","name":"e"}',
      ),
    );
    expect(result.header.claims.map((each) => each.label)).toEqual(['Algorithm', 'Type', 'Key ID', 'Content type']);
    expect(result.payload.claims.map((each) => each.label)).toEqual([
      'Issuer', 'Subject', 'Audience', 'Expires', 'Not before', 'Issued at', 'JWT ID', null,
    ]);
  });

  it('does not take a label from the prototype of an object', () => {
    const result = signed(token('{"alg":"HS256","constructor":1}', '{"toString":2,"__proto__":3}'));
    expect(claim(result.header, 'constructor')?.label).toBeNull();
    expect(result.payload.claims.map((each) => each.label)).toEqual([null, null]);
  });

  it('keeps every digit of a large number', () => {
    const result = signed(token('{"alg":"HS256"}', '{"id":12345678901234567890123,"ratio":1.10,"tiny":1E-400}'));
    expect(result.payload.claims.map((each) => each.value)).toEqual(['12345678901234567890123', '1.10', '1E-400']);
    expect(result.payload.json).toContain('"id": 12345678901234567890123');
  });

  it('shows strings without quotes or escapes, in any script', () => {
    const result = signed(token('{"alg":"HS256"}', '{"name":"Zoë \\"Z\\" 😀","path":"a\\/b","empty":"","\\u0061":"x"}'));
    expect(result.payload.claims.map((each) => [each.name, each.value])).toEqual([
      ['name', 'Zoë "Z" 😀'],
      ['path', 'a/b'],
      ['empty', ''],
      ['a', 'x'],
    ]);
  });

  it('shows nested objects and arrays as indented JSON', () => {
    const result = signed(token('{"alg":"HS256"}', '{"aud":["a","b"],"roles":{"admin":false,"ids":[1,[]]},"none":null}'));
    expect(result.payload.claims.map((each) => [each.value, each.type])).toEqual([
      ['[\n  "a",\n  "b"\n]', 'array'],
      ['{\n  "admin": false,\n  "ids": [\n    1,\n    []\n  ]\n}', 'object'],
      ['null', 'null'],
    ]);
  });

  it('keeps a repeated claim and the order claims are in', () => {
    const result = signed(token('{"alg":"HS256"}', '{"b":1,"a":2,"b":3}'));
    expect(result.payload.claims.map((each) => `${each.name}=${each.value}`)).toEqual(['b=1', 'a=2', 'b=3']);
  });

  it('reads times only from numbers', () => {
    const result = signed(token('{"alg":"HS256","iat":1}', '{"exp":"1300819380","nbf":1.5,"iat":-1,"auth_time":2}'));
    expect(claim(result.header, 'iat')?.time).toBeNull();
    expect(claim(result.payload, 'exp')?.time).toEqual({
      ok: false,
      reason: 'Not a time: it should be a number of seconds since 1970.',
    });
    expect(claim(result.payload, 'nbf')?.time).toEqual({ ok: true, seconds: 1.5 });
    expect(claim(result.payload, 'iat')?.time).toEqual({ ok: true, seconds: -1 });
    expect(claim(result.payload, 'auth_time')?.time).toBeNull();
  });

  it('does not make a date of a time too far from 1970', () => {
    const result = signed(token('{"alg":"HS256"}', '{"exp":8640000000001,"nbf":1e400,"iat":8640000000000}'));
    const reason = 'Too far from 1970 to show as a date.';
    expect(claim(result.payload, 'exp')?.time).toEqual({ ok: false, reason });
    expect(claim(result.payload, 'nbf')?.time).toEqual({ ok: false, reason });
    expect(claim(result.payload, 'iat')?.time).toEqual({ ok: true, seconds: 8640000000000 });
  });

  it('gives no algorithm when alg is missing or not a string', () => {
    expect(signed(token('{"typ":"JWT"}', '{}')).algorithm).toBeNull();
    expect(signed(token('{"alg":256}', '{}')).algorithm).toBeNull();
  });

  describe('pasted text', () => {
    it('ignores a leading Bearer in any case', () => {
      for (const prefix of ['Bearer ', 'bearer  ', 'BEARER\t', '  Bearer\n']) {
        expect(signed(prefix + RFC_TOKEN).signature).toBe(signed(RFC_TOKEN).signature);
      }
    });

    it('ignores whitespace and line breaks around and inside the token', () => {
      const wrapped = `\n  ${RFC_TOKEN.slice(0, 30)}\r\n${RFC_TOKEN.slice(30, 90)} \n${RFC_TOKEN.slice(90)}\n\n`;
      expect(signed(wrapped)).toEqual(signed(RFC_TOKEN));
    });
  });

  describe('an unsecured token', () => {
    it('reads the unsecured example of RFC 7519, with its empty signature', () => {
      const result = signed(RFC_UNSECURED);
      expect(result.algorithm).toBe('none');
      expect(result.signature).toBe('');
      expect(claim(result.payload, 'iss')?.value).toBe('joe');
    });
  });

  describe('an encrypted token', () => {
    it('reads only the header', () => {
      expect(parseJwt(ENCRYPTED)).toEqual({
        kind: 'encrypted',
        header: {
          claims: [
            { name: 'alg', label: 'Algorithm', value: 'RSA1_5', type: 'string', time: null },
            { name: 'enc', label: 'Encryption', value: 'A128CBC-HS256', type: 'string', time: null },
          ],
          json: '{\n  "alg": "RSA1_5",\n  "enc": "A128CBC-HS256"\n}',
        },
      });
    });

    it('says which part of it is not Base64url', () => {
      expect(errorOf(ENCRYPTED.replace('aXY', 'a$Y'))).toBe(
        'The initialization vector is not Base64url: "$" at position 59 is not a Base64url character.',
      );
    });
  });

  describe('errors', () => {
    it('counts the parts', () => {
      const message = (count: string) =>
        `A JSON Web Token has three parts separated by dots, or five if it is encrypted. This has ${count}.`;
      expect(errorOf('abc')).toBe(message('one'));
      expect(errorOf(RFC_TOKEN.slice(0, RFC_TOKEN.lastIndexOf('.')))).toBe(message('two'));
      expect(errorOf(`${RFC_TOKEN}.abc`)).toBe(message('four'));
      expect(errorOf(`${ENCRYPTED}.abc`)).toBe(message('six'));
      expect(errorOf('a.'.repeat(9) + 'a')).toBe(message('10'));
    });

    it('names a part that is not Base64url, and where', () => {
      expect(errorOf('eyJ.ey$J.sig')).toBe('The payload is not Base64url: "$" at position 7 is not a Base64url character.');
      expect(errorOf(`${RFC_TOKEN}!`)).toBe(
        'The signature is not Base64url: "!" at position 180 is not a Base64url character.',
      );
      expect(errorOf('e/J.e.s')).toBe(
        'The header is not Base64url: "/" at position 2 is standard Base64. A token uses "-" and "_" in place of "+" and "/".',
      );
      expect(errorOf('eyJhbGciOiJub25lIn0=.e30.')).toBe(
        'The header is not Base64url: it ends with "=" padding at position 20, which a token leaves out.',
      );
      expect(errorOf('a\u200bb.c.d')).toBe('The header is not Base64url: U+200B at position 2 is not a Base64url character.');
      expect(errorOf('a😀.c.d')).toBe('The header is not Base64url: "😀" at position 2 is not a Base64url character.');
      expect(errorOf('abcde.e30.')).toBe(
        'The header is not Base64url: its length is one character too long or too short.',
      );
    });

    it('says when the header or payload is empty', () => {
      expect(errorOf('.e30.sig')).toBe('The header is empty.');
      expect(errorOf(`${encode('{}')}..sig`)).toBe('The payload is empty.');
      expect(errorOf(token('{}', '  '))).toBe('The payload is empty.');
    });

    it('says when a part is not UTF-8 text', () => {
      expect(errorOf(`${encode('{}')}.${bytesToBase64(Uint8Array.of(0xff, 0xfe), { urlSafe: true, padding: false })}.`)).toBe(
        'The payload is not UTF-8 text.',
      );
    });

    it('says where a part is not valid JSON', () => {
      expect(errorOf(token('{"alg":"HS256"', '{}'))).toBe('The header is not valid JSON. At column 1: This "{" is not closed.');
      expect(errorOf(token('{}', '{\n"a": 1\n"b": 2}'))).toBe(
        'The payload is not valid JSON. At line 3, column 1: Expected a comma or "}", not a string.',
      );
      expect(errorOf(token('{}', 'hello'))).toBe('The payload is not valid JSON. At column 1: "hello" is not a JSON value.');
    });

    it('says when a part is JSON but not an object', () => {
      expect(errorOf(token('[]', '{}'))).toBe('The header is JSON, but an array, not an object.');
      expect(errorOf(token('{}', '"text"'))).toBe('The payload is JSON, but a string, not an object.');
      expect(errorOf(token('{}', '12'))).toBe('The payload is JSON, but a number, not an object.');
      expect(errorOf(token('{}', 'true'))).toBe('The payload is JSON, but true or false, not an object.');
      expect(errorOf(token('{}', 'null'))).toBe('The payload is JSON, but null, not an object.');
    });

    it('reports a bad header before a bad payload', () => {
      expect(errorOf(token('[]', '[]'))).toBe('The header is JSON, but an array, not an object.');
    });
  });
});

describe('validityAt', () => {
  const payload = (json: string) => signed(token('{"alg":"HS256"}', json)).payload;

  it('is expired from the moment of exp on', () => {
    const claims = payload('{"exp":1000}');
    expect(validityAt(claims, 999.9)).toEqual({ state: 'valid', exp: 1000 });
    expect(validityAt(claims, 1000)).toEqual({ state: 'expired', exp: 1000 });
  });

  it('is not yet valid before nbf', () => {
    const claims = payload('{"nbf":1000,"exp":2000}');
    expect(validityAt(claims, 999)).toEqual({ state: 'not-yet-valid', nbf: 1000 });
    expect(validityAt(claims, 1000)).toEqual({ state: 'valid', exp: 2000 });
  });

  it('is valid with no times at all', () => {
    expect(validityAt(payload('{"sub":"a"}'), 1e9)).toEqual({ state: 'valid', exp: null });
  });

  it('leaves out times that are not numbers', () => {
    expect(validityAt(payload('{"exp":"1000","nbf":"2000"}'), 1500)).toEqual({ state: 'valid', exp: null });
  });

  it('puts expired before not yet valid', () => {
    expect(validityAt(payload('{"nbf":2000,"exp":1000}'), 1500)).toEqual({ state: 'expired', exp: 1000 });
  });
});

describe('formatLocalTime', () => {
  it('shows the date, time and offset from UTC', () => {
    expect(formatLocalTime(1300819380, 0)).toBe('2011-03-22 18:43:00 UTC+00:00');
    expect(formatLocalTime(0, 0)).toBe('1970-01-01 00:00:00 UTC+00:00');
    expect(formatLocalTime(1300819380, -420)).toBe('2011-03-22 11:43:00 UTC-07:00');
    expect(formatLocalTime(1300819380, 330)).toBe('2011-03-23 00:13:00 UTC+05:30');
  });

  it('uses the time zone of the device by default', () => {
    const offset = -new Date(1300819380 * 1000).getTimezoneOffset();
    expect(formatLocalTime(1300819380)).toBe(formatLocalTime(1300819380, offset));
  });

  it('drops a fraction of a second', () => {
    expect(formatLocalTime(1.999, 0)).toBe('1970-01-01 00:00:01 UTC+00:00');
    expect(formatLocalTime(-0.5, 0)).toBe('1969-12-31 23:59:59 UTC+00:00');
  });

  it('shows years before 1000 and after 9999', () => {
    expect(formatLocalTime(-30610224000, 0)).toBe('1000-01-01 00:00:00 UTC+00:00');
    expect(formatLocalTime(8.64e12, 0)).toBe('275760-09-13 00:00:00 UTC+00:00');
  });
});

describe('formatDuration', () => {
  it('uses the largest whole unit', () => {
    expect(formatDuration(0.5)).toBe('less than a second');
    expect(formatDuration(1)).toBe('1 second');
    expect(formatDuration(59)).toBe('59 seconds');
    expect(formatDuration(60)).toBe('1 minute');
    expect(formatDuration(3_599)).toBe('59 minutes');
    expect(formatDuration(7_200)).toBe('2 hours');
    expect(formatDuration(86_400 * 3)).toBe('3 days');
    expect(formatDuration(86_400 * 45)).toBe('1 month');
    expect(formatDuration(86_400 * 800)).toBe('2 years');
  });

  it('ignores the sign', () => {
    expect(formatDuration(-90)).toBe('1 minute');
  });
});
