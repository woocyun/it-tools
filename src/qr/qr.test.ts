import { utf8Encode } from '@/encoding/utf8';

import { qrPng } from './png';
import { encodeQr, ERROR_CORRECTION_LEVELS, type ErrorCorrection, type QrCode } from './qr';
import { scan } from './testing';

const LEVELS = ERROR_CORRECTION_LEVELS.map((level) => level.value);

function codeFor(text: string, level: ErrorCorrection = 'M'): QrCode {
  const result = encodeQr(text, level);
  if (!result.ok) throw new Error(`Too long: ${result.length} of ${result.limit}`);
  return result.code;
}

describe('encodeQr', () => {
  const samples = {
    URL: 'https://example.com/path?query=a%20b&x=1#top',
    digits: '01234567890123',
    'capitals and symbols': 'HTTPS://EXAMPLE.COM/A-B $%*+.:1',
    'accents, as short as they get': 'é',
    'several scripts': 'Grüße, Привет, שלום, 日本語, हिन्दी',
    emoji: 'Party 🎉👩‍👩‍👧🇨🇦',
    'spaces and line breaks': '  two\nlines\t\r\n ',
  };

  for (const [name, text] of Object.entries(samples)) {
    it(`makes a code that scans back to the same text: ${name}`, () => {
      for (const level of LEVELS) {
        expect(scan(qrPng(codeFor(text, level), 400))?.text).toBe(text);
      }
    });
  }

  it('stores text as UTF-8', () => {
    const text = 'é日🎉';
    expect(scan(qrPng(codeFor(text), 400))?.bytes).toEqual(Array.from(utf8Encode(text)));
  });

  it('encodes half of a surrogate pair as a replacement character', () => {
    expect(scan(qrPng(codeFor('a\ud83c'), 400))?.text).toBe('a�');
  });

  it('uses the chosen level, also when a stronger one would fit', () => {
    // The two modules at the left of the first format row name the level, under a fixed mask.
    const names: Record<string, ErrorCorrection> = { '11': 'L', '10': 'M', '01': 'Q', '00': 'H' };
    for (const level of LEVELS) {
      const { rows } = codeFor('a', level);
      expect(names[`${Number(rows[8][0])}${Number(rows[8][1])}`]).toBe(level);
    }
  });

  it('makes a larger code for longer text and for stronger correction', () => {
    expect(codeFor('a').size).toBe(21);
    expect(codeFor('a'.repeat(100)).size).toBeGreaterThan(codeFor('a'.repeat(50)).size);
    expect(codeFor('a'.repeat(100), 'H').size).toBeGreaterThan(codeFor('a'.repeat(100), 'L').size);
  });

  // Table 7 of ISO/IEC 18004, version 40.
  const limits: Record<ErrorCorrection, Record<string, number>> = {
    L: { '7': 7089, A: 4296, a: 2953 },
    M: { '7': 5596, A: 3391, a: 2331 },
    Q: { '7': 3993, A: 2420, a: 1663 },
    H: { '7': 3057, A: 1852, a: 1273 },
  };

  for (const level of LEVELS) {
    it(`fills the largest code at level ${level} and refuses one character more`, () => {
      for (const [character, limit] of Object.entries(limits[level])) {
        expect(codeFor(character.repeat(limit), level).size).toBe(177);
        expect(encodeQr(character.repeat(limit + 1), level)).toEqual({ ok: false, length: limit + 1, limit });
      }
    });
  }

  it('scans at the largest size', () => {
    const text = 'Long text. '.repeat(300).slice(0, 2331);
    const found = scan(qrPng(codeFor(text), 960));
    expect(found?.version).toBe(40);
    expect(found?.text).toBe(text);
  });

  it('counts bytes, not characters, against the limit', () => {
    expect(encodeQr('🎉'.repeat(583), 'M')).toEqual({ ok: false, length: 2332, limit: 2331 });
    expect(encodeQr('🎉'.repeat(582), 'M').ok).toBe(true);
  });
});
