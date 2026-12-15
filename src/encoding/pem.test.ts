import { toPem } from './pem';

describe('toPem', () => {
  it('wraps Base64 in lines of 64 characters between the label lines', () => {
    const pem = toPem('PUBLIC KEY', new Uint8Array(100).fill(0xff));
    const lines = pem.split('\n');
    expect(lines[0]).toBe('-----BEGIN PUBLIC KEY-----');
    expect(lines.slice(1, 4).map((line) => line.length)).toEqual([64, 64, 8]);
    // 99 bytes of 0xff are 132 slashes; the last byte is "/w==".
    expect(lines.slice(1, 4).join('')).toBe(`${'/'.repeat(133)}w==`);
    expect(lines[4]).toBe('-----END PUBLIC KEY-----');
    expect(lines[5]).toBe('');
  });

  it('writes a line of exactly 64 characters without an empty line after it', () => {
    expect(toPem('X', new Uint8Array(48))).toBe(`-----BEGIN X-----\n${'A'.repeat(64)}\n-----END X-----\n`);
  });

  it('rejects a label that is not upper-case words', () => {
    expect(() => toPem('private key', new Uint8Array(1))).toThrow();
    expect(() => toPem('A-----B', new Uint8Array(1))).toThrow();
  });
});
