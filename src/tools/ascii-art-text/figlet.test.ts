import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  artText,
  describeLayout,
  FigFontError,
  LAYOUT_KERN,
  LAYOUT_SMUSH,
  layoutBits,
  parseFigFont,
  renderFiglet,
  REQUIRED_CODES,
  smushCharacters,
  SMUSH_BIG_X,
  SMUSH_EQUAL,
  SMUSH_HARDBLANK,
  SMUSH_HIERARCHY,
  SMUSH_LOWLINE,
  SMUSH_PAIR,
  type RenderOptions,
} from './figlet';
import { bundledFonts, FONT_CHOICES, loadFont, type FontId } from './fonts';

function fixture(name: string): string {
  return readFileSync(join(__dirname, 'fixtures', name), 'latin1');
}

function draw(fontId: FontId, text: string, options: RenderOptions = {}): string {
  return renderFiglet(loadFont(fontId), text, options).lines.join('\n') + '\n';
}

/** Whether `part` appears in `whole` as whole lines. */
function containsLines(whole: string, part: string): boolean {
  return ('\n' + whole).includes('\n' + part);
}

/**
 * A small font for tests: every required character is a blank 1 column wide unless given, each row ends with `@` and
 * the last row of a character with `@@`.
 */
function makeFont(header: string, glyphs: Record<string, string[]>, extra = ''): string {
  const height = Number(header.split(/\s+/)[1]);
  const lines = [header];
  const comments = Number(header.split(/\s+/)[5]);
  for (let i = 0; i < comments; i++) lines.push(`comment ${i + 1}`);
  for (const code of REQUIRED_CODES) {
    const glyph = glyphs[String.fromCodePoint(code)] ?? Array.from({ length: height }, () => ' ');
    glyph.forEach((row, index) => lines.push(row + (index === height - 1 ? '@@' : '@')));
  }
  return lines.join('\n') + '\n' + extra;
}

describe('parseFigFont', () => {
  it('reads the header fields, comments and characters', () => {
    const font = parseFigFont(makeFont('flf2a$ 2 1 8 15 2 0 24463 3', { A: ['/\\', '||'] }));
    expect(font).toMatchObject({
      hardblank: '$',
      height: 2,
      baseline: 1,
      maxLength: 8,
      oldLayout: 15,
      printDirection: 0,
      fullLayout: 24463,
      comments: ['comment 1', 'comment 2'],
    });
    expect(font.characters.size).toBe(102);
    expect(font.characters.get(65)).toEqual(['/\\', '||']);
  });

  it('derives the full layout from the old layout when it is missing', () => {
    const full = (old: number) => parseFigFont(makeFont(`flf2a$ 1 1 4 ${old} 0`, {})).fullLayout;
    expect(full(-1)).toBe(0);
    expect(full(0)).toBe(LAYOUT_KERN);
    expect(full(15)).toBe(LAYOUT_SMUSH | 15);
    expect(parseFigFont(makeFont('flf2a$ 1 1 4 0 0', {})).printDirection).toBe(0);
  });

  it('removes endmarks, doubled or not, and trailing whitespace, but keeps hardblanks', () => {
    const text = makeFont('flf2a# 2 1 4 0 0', { B: ['#b#', 'bb'] }).replace('#b#@\n', '#b##   \n');
    const font = parseFigFont(text);
    expect(font.hardblank).toBe('#');
    // A row's endmark is its last character before trailing spaces; every copy of it at the end goes.
    expect(font.characters.get(66)).toEqual(['#b', 'bb']);
  });

  it('reads code-tagged characters in decimal, octal and hexadecimal, and ignores negative codes', () => {
    const extra = ['0x263A  WHITE SMILING FACE', ':)@', ':)@@', '0351 e acute', 'e@', 'e@@', '-5 translation', 'x@', 'x@@']
      .concat(['256', 'A@', 'A@@'])
      .join('\n');
    const font = parseFigFont(makeFont('flf2a$ 2 1 4 0 0', {}, extra));
    expect(font.characters.get(0x263a)).toEqual([':)', ':)']);
    expect(font.characters.get(0o351)).toEqual(['e', 'e']);
    expect(font.characters.get(256)).toEqual(['A', 'A']);
    expect(font.characters.has(-5)).toBe(false);
    expect(font.characters.size).toBe(105);
  });

  it('refuses text that is not a FIGfont', () => {
    expect(() => parseFigFont('tlf2a$ 1 1 1 0 0')).toThrow(FigFontError);
    expect(() => parseFigFont('flf2a$ 6 5')).toThrow(FigFontError);
    expect(() => parseFigFont('')).toThrow(FigFontError);
  });

  it('keeps the characters it could read from a font that stops early', () => {
    const text = makeFont('flf2a$ 1 1 4 0 0', {}).split('\n').slice(0, 11).join('\n');
    expect(parseFigFont(text).characters.size).toBe(10);
  });
});

describe('smushCharacters', () => {
  const all = LAYOUT_SMUSH | 63;
  const smush = (left: string, right: string, bits = all) => smushCharacters(left, right, bits, '$');

  it('lets blanks give way in every mode, and kerning smush nothing else', () => {
    expect(smush(' ', 'x', LAYOUT_KERN)).toBe('x');
    expect(smush('x', ' ', 0)).toBe('x');
    expect(smush('x', 'x', LAYOUT_KERN)).toBeUndefined();
  });

  it('applies the equal character rule, but not to hardblanks', () => {
    expect(smush('|', '|', LAYOUT_SMUSH | SMUSH_EQUAL)).toBe('|');
    expect(smush('a', 'b', LAYOUT_SMUSH | SMUSH_EQUAL)).toBeUndefined();
    expect(smush('$', '$', LAYOUT_SMUSH | SMUSH_EQUAL)).toBeUndefined();
  });

  it('applies the underscore rule', () => {
    const bits = LAYOUT_SMUSH | SMUSH_LOWLINE;
    expect(smush('_', '/', bits)).toBe('/');
    expect(smush('(', '_', bits)).toBe('(');
    expect(smush('_', 'x', bits)).toBeUndefined();
  });

  it('applies the hierarchy rule: the character of the later class wins', () => {
    const bits = LAYOUT_SMUSH | SMUSH_HIERARCHY;
    expect(smush('|', '/', bits)).toBe('/');
    expect(smush('}', '\\', bits)).toBe('}');
    expect(smush('<', '[', bits)).toBe('<');
    expect(smush('/', '\\', bits)).toBeUndefined();
  });

  it('applies the opposite pair rule', () => {
    const bits = LAYOUT_SMUSH | SMUSH_PAIR;
    expect(smush('[', ']', bits)).toBe('|');
    expect(smush('}', '{', bits)).toBe('|');
    expect(smush(')', '(', bits)).toBe('|');
    expect(smush('(', ']', bits)).toBeUndefined();
  });

  it('applies the big X rule in its order only', () => {
    const bits = LAYOUT_SMUSH | SMUSH_BIG_X;
    expect(smush('/', '\\', bits)).toBe('|');
    expect(smush('\\', '/', bits)).toBe('Y');
    expect(smush('>', '<', bits)).toBe('X');
    expect(smush('<', '>', bits)).toBeUndefined();
  });

  it('applies the hardblank rule', () => {
    expect(smush('$', '$', LAYOUT_SMUSH | SMUSH_HARDBLANK)).toBe('$');
    expect(smush('$', '|', all)).toBeUndefined();
  });

  it('smushes universally when no rule is set: the later character wins, but not over a hardblank', () => {
    expect(smush('a', 'b', LAYOUT_SMUSH)).toBe('b');
    expect(smush('a', '$', LAYOUT_SMUSH)).toBe('a');
    expect(smush('$', 'b', LAYOUT_SMUSH)).toBe('b');
  });
});

describe('layout modes', () => {
  const header = 'flf2a$ 2 1 4 -1 0 0 128';
  const glyphs = { L: ['|  ', '|_ '], J: ['  |', ' _|'], H: ['$|', '$|'], o: ['oo', 'oo'] };
  const font = parseFigFont(makeFont(header, glyphs));
  const lines = (text: string, layout: RenderOptions['layout']) => renderFiglet(font, text, { layout }).lines;

  it('puts letters side by side at full width', () => {
    expect(lines('LJ', 'full')).toEqual(['|    |', '|_  _|']);
  });

  it('moves letters together until they touch when fitted', () => {
    expect(lines('LJ', 'fitted')).toEqual(['|  |', '|__|']);
  });

  it('overlaps one more column when smushed, here universally', () => {
    expect(lines('LJ', 'smushed')).toEqual(['| |', '|_|']);
    expect(lines('LJ', 'universal')).toEqual(['| |', '|_|']);
    expect(lines('oo', 'universal')).toEqual(['ooo', 'ooo']);
  });

  it('shows hardblanks as spaces, which stop fitted letters', () => {
    expect(lines('oH', 'fitted')).toEqual(['oo |', 'oo |']);
    expect(lines('oH', 'universal')).toEqual(['oo|', 'oo|']);
  });

  it('uses the font layout by default', () => {
    expect(layoutBits(font, 'default')).toBe(LAYOUT_SMUSH);
    expect(lines('LJ', 'default')).toEqual(['| |', '|_|']);
  });

  it('describes a layout', () => {
    expect(describeLayout(0)).toBe('Full width');
    expect(describeLayout(LAYOUT_KERN)).toBe('Fitted');
    expect(describeLayout(LAYOUT_SMUSH)).toBe('Smushed universally');
    expect(describeLayout(LAYOUT_SMUSH | SMUSH_BIG_X)).toBe('Smushed by the big X rule');
    expect(describeLayout(LAYOUT_SMUSH | SMUSH_EQUAL | SMUSH_LOWLINE | SMUSH_PAIR)).toBe(
      'Smushed by the equal character, underscore and opposite pair rules',
    );
  });
});

describe('characters', () => {
  it('skips characters the font lacks, or draws the placeholder, and lists each once', () => {
    const standard = loadFont('standard');
    const skipped = renderFiglet(standard, 'a€b€é');
    expect(skipped.missing).toEqual(['€', 'é']);
    expect(skipped.lines).toEqual(renderFiglet(standard, 'ab').lines);
    const marked = renderFiglet(standard, 'a€b', { placeholder: '?' });
    expect(marked.lines).toEqual(renderFiglet(standard, 'a?b').lines);
    expect(marked.missing).toEqual(['€']);
  });

  it('draws the German letters every font has', () => {
    expect(renderFiglet(loadFont('standard'), 'Äß').missing).toEqual([]);
  });

  it('treats tabs as spaces, ignores control characters and breaks lines at line breaks', () => {
    const standard = loadFont('standard');
    expect(renderFiglet(standard, 'a\tb').lines).toEqual(renderFiglet(standard, 'a b').lines);
    expect(renderFiglet(standard, 'a\u0007b').lines).toEqual(renderFiglet(standard, 'ab').lines);
    const twoLines = renderFiglet(standard, 'a\r\nb').lines;
    expect(twoLines).toEqual([...renderFiglet(standard, 'a').lines, ...renderFiglet(standard, 'b').lines]);
  });

  it('draws nothing for empty text', () => {
    expect(renderFiglet(loadFont('standard'), '').lines).toEqual([]);
  });
});

describe('artText', () => {
  it('removes trailing spaces and the blank lines at the end, but keeps blank lines between', () => {
    expect(artText([' _  ', '| | ', '    ', ' x ', '   ', ''])).toBe(' _\n| |\n\n x');
    expect(artText([])).toBe('');
  });
});

describe('compared with the figlet command', () => {
  const input = fixture('input.txt');

  it.each(FONT_CHOICES.map((choice) => choice.value))('draws %s as figlet does', (id) => {
    expect(containsLines(fixture('res002.txt'), draw(id, input, { maxWidth: 79 }))).toBe(true);
  });

  it('draws a known word in Standard', () => {
    expect(draw('standard', 'Hello')).toBe(
      [' _   _      _ _       ', '| | | | ___| | | ___  ', '| |_| |/ _ \\ | |/ _ \\ ', '|  _  |  __/ | | (_) |', '|_| |_|\\___|_|_|\\___/ ', '                      ', ''].join(
        '\n',
      ),
    );
  });

  it('breaks long text at word boundaries as figlet does', () => {
    expect(draw('standard', fixture('longtext.txt'), { maxWidth: 79 })).toBe(fixture('res003.txt'));
  });

  it('fits letters as figlet -k does', () => {
    expect(draw('standard', input, { layout: 'fitted', maxWidth: 79 })).toBe(fixture('res009.txt'));
  });

  it('draws at full width as figlet -W does', () => {
    expect(draw('standard', input, { layout: 'full', maxWidth: 79 })).toBe(fixture('res010.txt'));
  });

  it('smushes universally as figlet -o does', () => {
    expect(draw('standard', input, { layout: 'universal', maxWidth: 79 })).toBe(fixture('res011.txt'));
  });

  it('forces smushing by the font rules as figlet -S does', () => {
    // Standard already smushes by its rules; Block only fits, and has no rules, so it smushes universally.
    expect(draw('standard', input, { layout: 'smushed', maxWidth: 79 })).toBe(draw('standard', input, { maxWidth: 79 }));
    expect(draw('block', input, { layout: 'smushed' })).toBe(draw('block', input, { layout: 'universal' }));
    expect(draw('block', input, { layout: 'smushed' })).not.toBe(draw('block', input));
  });

  it('cuts off letters wider than the line as figlet -w5 does', () => {
    expect(draw('standard', input, { maxWidth: 4 })).toBe(fixture('res022.txt'));
  });
});

describe('bundled fonts', () => {
  it('has every font offered, with every required character and its credits', () => {
    expect(bundledFonts().map((font) => font.id)).toEqual(FONT_CHOICES.map((choice) => choice.value));
    for (const { value: id } of FONT_CHOICES) {
      const font = loadFont(id);
      expect(REQUIRED_CODES.every((code) => font.characters.has(code))).toBe(true);
      expect(font.characters.size).toBe(102);
      expect(font.comments.join('\n')).toMatch(/Glenn Chappell/);
      expect(font.comments.join('\n')).toMatch(/Permission is hereby given to modify this font/);
      expect(font.comments.at(-1)).toMatch(/^Cut down to printable ASCII .* by the IT Tools for iOS app/);
    }
  });
});
