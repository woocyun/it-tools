import { bytesToBase64 } from '@/encoding/base64';

import {
  dataUri,
  decodeInput,
  decodedLength,
  fileNameFor,
  formatBase64,
  formatCount,
  formatFileSize,
  headerBytes,
  previewText,
} from './base64-file';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0xfb, 0xff]);
const PNG_BASE64 = bytesToBase64(PNG);

describe('formatFileSize', () => {
  it('uses decimal units', () => {
    expect(formatFileSize(1)).toBe('1 byte');
    expect(formatFileSize(999)).toBe('999 bytes');
    expect(formatFileSize(1500)).toBe('1.5 KB');
    expect(formatFileSize(10_000_000)).toBe('10.0 MB');
  });

  it('groups counts by thousands', () => {
    expect(formatCount(999)).toBe('999');
    expect(formatCount(13_333_336)).toBe('13,333,336');
  });
});

describe('formatBase64', () => {
  const standard = bytesToBase64(Uint8Array.from({ length: 100 }, (_, index) => 250 - index));

  it('leaves standard Base64 as it is', () => {
    expect(formatBase64(standard, { urlSafe: false, lineBreaks: false })).toBe(standard);
  });

  it('makes URL-safe Base64 without padding', () => {
    const urlSafe = formatBase64('+/+/ab==', { urlSafe: true, lineBreaks: false });
    expect(urlSafe).toBe('-_-_ab');
  });

  it('breaks lines every 76 characters', () => {
    const lines = formatBase64(standard, { urlSafe: false, lineBreaks: true }).split('\n');
    expect(lines.map((line) => line.length)).toEqual([76, 60]);
    expect(lines.join('')).toBe(standard);
    expect(formatBase64('abcd', { urlSafe: false, lineBreaks: true })).toBe('abcd');
  });
});

describe('dataUri and previewText', () => {
  it('builds a data URI', () => {
    expect(dataUri('image/png', 'iVBO')).toBe('data:image/png;base64,iVBO');
  });

  it('cuts long text', () => {
    expect(previewText('abc', 5)).toEqual({ text: 'abc', truncated: false });
    expect(previewText('abcdefgh', 5)).toEqual({ text: 'abcde\u2026', truncated: true });
  });
});

describe('headerBytes and decodedLength', () => {
  it('decodes the start of long Base64', () => {
    const data = new Uint8Array(3000).map((_, index) => index % 256);
    const header = headerBytes(bytesToBase64(data));
    expect(header.length).toBeGreaterThanOrEqual(512);
    expect(Array.from(header.subarray(0, 4))).toEqual([0, 1, 2, 3]);
  });

  it('counts decoded bytes with and without padding', () => {
    expect(decodedLength('')).toBe(0);
    expect(decodedLength('YQ==')).toBe(1);
    expect(decodedLength('YQ')).toBe(1);
    expect(decodedLength('YWI=')).toBe(2);
    expect(decodedLength('YWJj')).toBe(3);
  });
});

describe('decodeInput', () => {
  it('decodes plain Base64 and detects the type', () => {
    const result = decodeInput(PNG_BASE64);
    expect(result).toMatchObject({ ok: true, file: { size: PNG.length, type: { mime: 'image/png', source: 'content' }, declaredMime: null } });
  });

  it('ignores whitespace, accepts the URL-safe alphabet and missing padding', () => {
    const urlSafe = PNG_BASE64.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const spaced = `  ${urlSafe.slice(0, 10)}\n${urlSafe.slice(10)}\r\n`;
    const result = decodeInput(spaced);
    expect(result.ok && result.file.base64).toBe(PNG_BASE64);
    expect(result.ok && result.file.size).toBe(PNG.length);
  });

  it('reads data URIs and keeps their declared type when the content is unknown', () => {
    const text = bytesToBase64(new TextEncoder().encode('hello'));
    expect(decodeInput(`data:text/plain;charset=utf-8;base64,${text}`)).toMatchObject({
      ok: true,
      file: { size: 5, declaredMime: 'text/plain', type: { mime: 'text/plain', extension: 'txt', source: 'declared' } },
    });
    expect(decodeInput(`data:application/x-thing;base64,${text}`)).toMatchObject({
      ok: true,
      file: { type: { mime: 'application/x-thing', extension: 'bin', source: 'declared' } },
    });
    expect(decodeInput(`DATA:;base64,${text}`)).toMatchObject({ ok: true, file: { declaredMime: null, type: { source: 'unknown' } } });
  });

  it('prefers the detected type over the declared one', () => {
    expect(decodeInput(`data:image/jpeg;base64,${PNG_BASE64}`)).toMatchObject({
      ok: true,
      file: { declaredMime: 'image/jpeg', type: { mime: 'image/png', source: 'content' } },
    });
  });

  it('gives the position of a bad character', () => {
    expect(decodeInput('YWJj*ZGVm')).toEqual({ ok: false, error: 'Not Base64: "*" at position 5.' });
    expect(decodeInput('data:text/plain;base64,YW.J')).toEqual({ ok: false, error: 'Not Base64: "." at position 26.' });
    expect(decodeInput('YW\u200bJj')).toEqual({ ok: false, error: 'Not Base64: U+200B at position 3.' });
    expect(decodeInput('YW\u00a0Jj')).toMatchObject({ ok: true });
    expect(decodeInput('\u{1F600}YWJj')).toEqual({ ok: false, error: 'Not Base64: "\u{1F600}" at position 1.' });
    expect(decodeInput('\u{1F600}=')).toMatchObject({ ok: false });
  });

  it('rejects padding in the middle, a bad length and bad padding', () => {
    expect(decodeInput('YQ==\nYWJj')).toEqual({ ok: false, error: 'Not Base64: "=" before the end at position 3.' });
    expect(decodeInput('YWJjZ')).toEqual({ ok: false, error: 'Not Base64: the length is one character too long or too short.' });
    expect(decodeInput('YWI==')).toEqual({ ok: false, error: 'Not Base64: the "=" padding at the end is wrong.' });
  });

  it('rejects empty input and data URIs that are not Base64', () => {
    expect(decodeInput('   ')).toEqual({ ok: false, error: 'There is no Base64 to decode.' });
    expect(decodeInput('data:text/plain;base64,')).toEqual({ ok: false, error: 'The data URI holds no data.' });
    expect(decodeInput('data:text/plain,hello')).toMatchObject({ ok: false, error: expect.stringContaining('no ";base64"') });
  });
});

describe('fileNameFor', () => {
  it('adds the extension when the name has none', () => {
    expect(fileNameFor('decoded', 'png')).toBe('decoded.png');
    expect(fileNameFor('photo.jpg', 'png')).toBe('photo.jpg');
    expect(fileNameFor('', 'bin')).toBe('file.bin');
  });

  it('removes folders and leading points', () => {
    expect(fileNameFor('../etc/passwd', 'txt')).toBe('-etc-passwd.txt');
    expect(fileNameFor('...hidden', 'txt')).toBe('hidden.txt');
    expect(fileNameFor('a:b\u0001c', 'bin')).toBe('a-b-c.bin');
  });
});
