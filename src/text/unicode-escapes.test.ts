import { ESCAPE_STYLES, escapeText, formatCodePoint, unescapeText, type EscapeStyle } from './unicode-escapes';

const cp = (...codes: number[]) => String.fromCodePoint(...codes);
const B = '\\';

const E_ACUTE = cp(0xe9);
const GRIN = cp(0x1f600);
/** Waving hand with a medium skin tone. */
const WAVE_TONE = cp(0x1f44b, 0x1f3fd);
/** Woman technologist: woman, zero-width joiner, laptop. */
const TECHNOLOGIST = cp(0x1f469, 0x200d, 0x1f4bb);
/** "e" with a combining acute accent. */
const E_COMBINING = cp(0x65, 0x301);

describe('formatCodePoint', () => {
  it('pads to four hex digits', () => {
    expect(formatCodePoint(0x41)).toBe('U+0041');
    expect(formatCodePoint(0x1f600)).toBe('U+1F600');
    expect(formatCodePoint(0x10ffff)).toBe('U+10FFFF');
  });
});

describe('escapeText', () => {
  const text = `A${E_ACUTE}${GRIN}`;
  const expected: Record<EscapeStyle, string> = {
    'code-points': 'U+0041 U+00E9 U+1F600',
    js: `${B}u0041${B}u00E9${B}uD83D${B}uDE00`,
    'js-braces': `${B}u{41}${B}u{E9}${B}u{1F600}`,
    css: `${B}0041 ${B}00E9 ${B}1F600`,
    'html-hex': '&#x41;&#xE9;&#x1F600;',
    'html-decimal': '&#65;&#233;&#128512;',
    python: `${B}u0041${B}u00E9${B}U0001F600`,
    percent: '%41%C3%A9%F0%9F%98%80',
  };

  it.each(ESCAPE_STYLES)('writes every character in the %s style', (style) => {
    expect(escapeText(text, style)).toBe(expected[style]);
  });

  it('keeps ASCII when asked to escape only other characters', () => {
    expect(escapeText(`caf${E_ACUTE} ${GRIN}`, 'js', true)).toBe(`caf${B}u00E9 ${B}uD83D${B}uDE00`);
    expect(escapeText(`caf${E_ACUTE}`, 'html-hex', true)).toBe('caf&#xE9;');
    expect(escapeText(`caf${E_ACUTE}`, 'percent', true)).toBe('caf%C3%A9');
    expect(escapeText(`${E_ACUTE}a`, 'css', true)).toBe(`${B}00E9 a`);
    expect(escapeText(`a${GRIN}`, 'python', true)).toBe(`a${B}U0001F600`);
  });

  it('escapes ASCII that would be read as the start of an escape', () => {
    expect(escapeText(`${B}u0041 ${E_ACUTE}`, 'js', true)).toBe(`${B}u005Cu0041 ${B}u00E9`);
    expect(escapeText('100% &#65; U+0041', 'html-decimal', true)).toBe('100&#37; &#38;#65; U&#43;0041');
  });

  it('escapes separators too when nothing else would stay as it is', () => {
    expect(escapeText(`${E_ACUTE} ${E_ACUTE}`, 'html-hex', true)).toBe('&#xE9;&#x20;&#xE9;');
    expect(escapeText('abc', 'js', true)).toBe('abc');
    expect(escapeText('  ', 'js', true)).toBe('  ');
  });

  it('always lists every character as code points', () => {
    expect(escapeText('Hi', 'code-points', true)).toBe('U+0048 U+0069');
    expect(escapeText('', 'code-points')).toBe('');
  });

  it('writes each code point of emoji sequences and combining marks', () => {
    expect(escapeText(WAVE_TONE, 'code-points')).toBe('U+1F44B U+1F3FD');
    expect(escapeText(TECHNOLOGIST, 'js-braces')).toBe(`${B}u{1F469}${B}u{200D}${B}u{1F4BB}`);
    expect(escapeText(E_COMBINING, 'html-hex')).toBe('&#x65;&#x301;');
  });

  it('writes a lone surrogate as its code unit, and as U+FFFD in UTF-8', () => {
    const lone = String.fromCharCode(0xd800);
    expect(escapeText(lone, 'js')).toBe(`${B}uD800`);
    expect(escapeText(lone, 'percent')).toBe('%EF%BF%BD');
  });
});

describe('unescapeText', () => {
  const ok = (input: string) => {
    const result = unescapeText(input);
    if (!result.ok) throw new Error(`failed: ${JSON.stringify(result.error)}`);
    return result.text;
  };

  it.each(ESCAPE_STYLES)('reads back the %s style', (style) => {
    for (const text of ['Hi', `caf${E_ACUTE}`, GRIN, WAVE_TONE, TECHNOLOGIST, E_COMBINING, 'a b,c\nd', `${B}%&#U+`]) {
      expect(ok(escapeText(text, style))).toBe(text);
      expect(ok(escapeText(text, style, true))).toBe(text);
    }
  });

  it('reads plain code point lists, with or without separators', () => {
    expect(ok('U+0048 U+0069')).toBe('Hi');
    expect(ok('U+0048, U+0069')).toBe('Hi');
    expect(ok('U+0048\nU+0069')).toBe('Hi');
    expect(ok('u+48u+69')).toBe('Hi');
    expect(ok('U+1F600')).toBe(GRIN);
  });

  it('reads styles mixed together', () => {
    expect(ok(`U+0048 ${B}u0069 &#x21; &#33; %F0%9F%98%80 ${B}u{1F600} ${B}1F600 ${B}U0001F600`)).toBe(
      `Hi!!${GRIN}${GRIN}${GRIN}${GRIN}`,
    );
  });

  it('keeps other text as it is, spaces included', () => {
    expect(ok(`caf${B}u00E9 au lait`)).toBe(`caf${E_ACUTE} au lait`);
    expect(ok('plain text')).toBe('plain text');
    const result = unescapeText('plain');
    expect(result.ok && result.escapes).toBe(0);
  });

  it('joins surrogate pairs, also across separators', () => {
    expect(ok(`${B}uD83D${B}uDE00`)).toBe(GRIN);
    expect(ok(`${B}uD83D ${B}uDE00`)).toBe(GRIN);
    expect(ok('&#xD83D;&#xDE00;')).toBe(GRIN);
  });

  it('reads percent-encoded bytes across separators as UTF-8', () => {
    expect(ok('%C3 %A9')).toBe(E_ACUTE);
    expect(ok('%c3%a9')).toBe(E_ACUTE);
  });

  it('reads simple escapes and \\x', () => {
    expect(ok(`a${B}nb${B}t${B}${B}${B}"${B}x41`)).toBe('a\nb\t\\"A');
  });

  it('ends a CSS escape at one space or line break', () => {
    expect(ok(`${B}48 ${B}69`)).toBe('Hi');
    expect(ok(`a${B}E9  b`)).toBe(`a${E_ACUTE} b`);
    expect(ok(`a${B}E9\r\nb`)).toBe(`a${E_ACUTE}b`);
    // Six hex digits at most, so the 7 is a digit of its own.
    expect(ok(`${B}10FFFF7`)).toBe(`${cp(0x10ffff)}7`);
  });

  describe('errors', () => {
    const error = (input: string) => {
      const result = unescapeText(input);
      if (result.ok) throw new Error(`expected an error for ${input}`);
      return result.error;
    };

    it('finds escapes without enough digits', () => {
      expect(error(`ab${B}u12`)).toMatchObject({ reason: 'digits', index: 2, sequence: `${B}u12`, expected: '4 hex digits' });
      expect(error(`${B}U0001F6`)).toMatchObject({ reason: 'digits', expected: '8 hex digits' });
      expect(error(`${B}xG`)).toMatchObject({ reason: 'digits', expected: '2 hex digits' });
      expect(error(`${B}u{}`)).toMatchObject({ reason: 'digits', expected: 'hex digits' });
      expect(error('&#;')).toMatchObject({ reason: 'digits', expected: 'digits' });
      expect(error('&#x;')).toMatchObject({ reason: 'digits', expected: 'hex digits' });
      expect(error('x %4')).toMatchObject({ reason: 'digits', index: 2, sequence: '%4', expected: '2 hex digits' });
      expect(error('U+ ')).toMatchObject({ reason: 'digits', expected: '4 to 6 hex digits' });
    });

    it('finds escapes that are not closed', () => {
      expect(error(`${B}u{41`)).toMatchObject({ reason: 'unterminated', sequence: `${B}u{41`, expected: 'a closing }' });
      expect(error('a&#65 b')).toMatchObject({ reason: 'unterminated', index: 1, sequence: '&#65', expected: 'a closing ;' });
    });

    it('finds unknown escapes', () => {
      expect(error(`${B}q`)).toMatchObject({ reason: 'unknown-escape', sequence: `${B}q`, index: 0 });
      expect(error(`ok${B}`)).toMatchObject({ reason: 'unknown-escape', sequence: B, index: 2 });
      expect(error(`${B}${GRIN}`)).toMatchObject({ reason: 'unknown-escape', sequence: `${B}${GRIN}` });
    });

    it('finds lone surrogates', () => {
      expect(error(`${B}uD83D`)).toMatchObject({ reason: 'lone-surrogate', value: 0xd83d, index: 0 });
      expect(error(`${B}uD83Dx`)).toMatchObject({ reason: 'lone-surrogate', value: 0xd83d });
      expect(error(`a ${B}uDE00`)).toMatchObject({ reason: 'lone-surrogate', value: 0xde00, index: 2 });
      expect(error('U+D800')).toMatchObject({ reason: 'lone-surrogate', sequence: 'U+D800' });
      expect(error('&#55357;')).toMatchObject({ reason: 'lone-surrogate', value: 0xd83d });
    });

    it('finds values past U+10FFFF', () => {
      expect(error('U+110000')).toMatchObject({ reason: 'too-large', value: 0x110000, sequence: 'U+110000' });
      expect(error(`${B}u{FFFFFFFFFFFF}`)).toMatchObject({ reason: 'too-large' });
      expect(error(`${B}U00110000`)).toMatchObject({ reason: 'too-large' });
      expect(error('&#1114112;')).toMatchObject({ reason: 'too-large', value: 0x110000 });
      expect(error('&#99999999999;')).toMatchObject({ reason: 'too-large' });
      expect(error(`${B}110000`)).toMatchObject({ reason: 'too-large' });
    });

    it('finds percent-encoded bytes that are not UTF-8', () => {
      expect(error('ok %C3')).toMatchObject({ reason: 'utf8', utf8: 'truncated', index: 3, sequence: '%C3' });
      expect(error('%41%FF')).toMatchObject({ reason: 'utf8', utf8: 'invalid-byte', index: 3, sequence: '%FF' });
      expect(error('%C3%41')).toMatchObject({ reason: 'utf8', utf8: 'missing-continuation', sequence: '%C3%41' });
      expect(error('%ED%A0%80')).toMatchObject({ reason: 'utf8', utf8: 'surrogate', index: 0 });
    });
  });
});
