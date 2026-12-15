import { decodeText, encodeText } from './convert';

describe('encodeText', () => {
  it('encodes text as standard Base64 with padding', () => {
    expect(encodeText('hello', 'standard')).toBe('aGVsbG8=');
    expect(encodeText('', 'standard')).toBe('');
  });

  it('encodes the UTF-8 bytes of non-ASCII text', () => {
    expect(encodeText('é', 'standard')).toBe('w6k=');
    expect(encodeText('😀', 'standard')).toBe('8J+YgA==');
  });

  it('writes URL-safe Base64 without padding', () => {
    expect(encodeText('😀', 'url-safe')).toBe('8J-YgA');
    expect(encodeText('hello', 'url-safe')).toBe('aGVsbG8');
  });
});

describe('decodeText', () => {
  it('decodes Base64 to text', () => {
    expect(decodeText('aGVsbG8=')).toEqual({ ok: true, kind: 'text', value: 'hello' });
  });

  it('decodes either alphabet, with or without padding', () => {
    expect(decodeText('8J+YgA==')).toEqual({ ok: true, kind: 'text', value: '😀' });
    expect(decodeText('8J-YgA')).toEqual({ ok: true, kind: 'text', value: '😀' });
  });

  it('round-trips multi-line text', () => {
    const text = 'line one\nline two\n\ttabbed — naïve';
    for (const variant of ['standard', 'url-safe'] as const) {
      expect(decodeText(encodeText(text, variant))).toEqual({ ok: true, kind: 'text', value: text });
    }
  });

  it('shows bytes that are not UTF-8 as hex', () => {
    // 0xff never appears in UTF-8.
    expect(decodeText('/wA=')).toEqual({ ok: true, kind: 'binary', value: 'ff 00', byteCount: 2 });
  });

  it('passes on the Base64 error', () => {
    expect(decodeText('not base64!')).toEqual({ ok: false, error: 'Not Base64: "!" at position 11.' });
  });
});
