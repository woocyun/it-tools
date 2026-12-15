import {
  type Color,
  colorNames,
  contrastLevel,
  contrastRatio,
  formatCmyk,
  formatColor,
  formatContrast,
  formatHex,
  formatHsl,
  formatHwb,
  formatOklab,
  formatOklch,
  formatRgb,
  type Notation,
  parseColor,
} from './color';
import { NAMED_COLORS } from './named-colors';

function read(input: string): Color {
  const result = parseColor(input);
  if (!result.ok) throw new Error(result.error);
  return result.color;
}

function errorOf(input: string): string | null {
  const result = parseColor(input);
  return result.ok ? null : result.error;
}

function notationOf(input: string): Notation | null {
  const result = parseColor(input);
  return result.ok ? result.notation : null;
}

function flags(input: string) {
  const result = parseColor(input);
  if (!result.ok) throw new Error(result.error);
  return { clamped: result.clamped, outOfGamut: result.outOfGamut };
}

const red: Color = { r: 255, g: 0, b: 0, alpha: 1 };
const dodgerBlue: Color = { r: 30, g: 144, b: 255, alpha: 1 };

describe('named colors', () => {
  const entries = Object.entries(NAMED_COLORS);

  it('has the 148 names of CSS Color 4, each with a six-digit hex value', () => {
    expect(entries).toHaveLength(148);
    for (const [name, hex] of entries) {
      expect(name).toMatch(/^[a-z]+$/);
      expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('has the values of the spec', () => {
    expect(NAMED_COLORS.aliceblue).toBe('#f0f8ff');
    expect(NAMED_COLORS.rebeccapurple).toBe('#663399');
    expect(NAMED_COLORS.yellowgreen).toBe('#9acd32');
    expect(NAMED_COLORS.green).toBe('#008000');
    expect(NAMED_COLORS.lime).toBe('#00ff00');
    expect(NAMED_COLORS.darkgray).toBe('#a9a9a9');
    expect(NAMED_COLORS.gray).toBe('#808080');
  });

  it('gives aliases the same value', () => {
    const aliases = [
      ['aqua', 'cyan'],
      ['fuchsia', 'magenta'],
      ['gray', 'grey'],
      ['darkgray', 'darkgrey'],
      ['darkslategray', 'darkslategrey'],
      ['dimgray', 'dimgrey'],
      ['lightgray', 'lightgrey'],
      ['lightslategray', 'lightslategrey'],
      ['slategray', 'slategrey'],
    ];
    for (const [a, b] of aliases) expect(NAMED_COLORS[a]).toBe(NAMED_COLORS[b]);
    // Apart from these aliases every name has its own color.
    expect(new Set(Object.values(NAMED_COLORS)).size).toBe(148 - aliases.length);
  });

  it('reads every name, in any case, and names the color back', () => {
    for (const [name, hex] of entries) {
      const result = parseColor(name.toUpperCase());
      expect(result.ok && result.notation).toBe('named');
      const color = read(name);
      expect(formatHex(color)).toBe(hex);
      expect(colorNames(color)).toContain(name);
    }
  });

  it('lists both names of an alias', () => {
    expect(colorNames(read('#0ff'))).toEqual(['aqua', 'cyan']);
  });

  it('names only exact, opaque matches', () => {
    expect(colorNames({ r: 255, g: 0, b: 1, alpha: 1 })).toEqual([]);
    expect(colorNames({ ...red, alpha: 0.5 })).toEqual([]);
    expect(colorNames(red)).toEqual(['red']);
  });

  it('reads and names transparent', () => {
    expect(read('transparent')).toEqual({ r: 0, g: 0, b: 0, alpha: 0 });
    expect(colorNames({ r: 0, g: 0, b: 0, alpha: 0 })).toEqual(['transparent']);
    expect(colorNames({ r: 1, g: 0, b: 0, alpha: 0 })).toEqual([]);
  });

  it('rejects unknown names', () => {
    expect(errorOf('dodger')).toBe('“dodger” is not a CSS color name.');
  });
});

describe('parseColor: hex', () => {
  it('reads 3, 4, 6 and 8 digits, with or without #, in either case', () => {
    expect(read('#f00')).toEqual(red);
    expect(read('F00')).toEqual(red);
    expect(read('#1E90FF')).toEqual(dodgerBlue);
    expect(read('1e90ff')).toEqual(dodgerBlue);
    expect(read('#f008')).toEqual({ ...red, alpha: 0.533 });
    expect(read('#ff000080')).toEqual({ ...red, alpha: 0.502 });
    expect(read('#ff000000')).toEqual({ ...red, alpha: 0 });
    expect(read('  #f00  ')).toEqual(red);
    expect(notationOf('#f00')).toBe('hex');
    expect(notationOf('abc')).toBe('hex');
  });

  it('says what is wrong with unfinished or invalid hex', () => {
    expect(errorOf('#')).toBe('Type the hex digits after “#”.');
    expect(errorOf('#1e')).toBe('A hex color has 3, 4, 6 or 8 digits, not 2.');
    expect(errorOf('#1e90f')).toBe('A hex color has 3, 4, 6 or 8 digits, not 5.');
    expect(errorOf('#1e90ffaa0')).toBe('A hex color has 3, 4, 6 or 8 digits, not 9.');
    expect(errorOf('#1g90ff')).toBe('“g” is not a hex digit.');
  });
});

describe('parseColor: rgb()', () => {
  it('reads the modern and the comma syntax', () => {
    expect(read('rgb(30 144 255)')).toEqual(dodgerBlue);
    expect(read('rgb(30, 144, 255)')).toEqual(dodgerBlue);
    expect(read('RGB( 30 ,144,255 )')).toEqual(dodgerBlue);
    expect(read('rgb(30 144 255 / 0.5)')).toEqual({ ...dodgerBlue, alpha: 0.5 });
    expect(read('rgba(30, 144, 255, 0.5)')).toEqual({ ...dodgerBlue, alpha: 0.5 });
    expect(read('rgba(30 144 255)')).toEqual(dodgerBlue);
    expect(read('rgb(30, 144, 255, 50%)')).toEqual({ ...dodgerBlue, alpha: 0.5 });
  });

  it('remembers which syntax was used', () => {
    const modern = parseColor('rgb(30 144 255)');
    const commas = parseColor('rgb(30, 144, 255)');
    expect(modern.ok && modern.commas).toBe(false);
    expect(commas.ok && commas.commas).toBe(true);
  });

  it('reads percentages, decimals, signs, exponents and none', () => {
    expect(read('rgb(100% 0% 0%)')).toEqual(red);
    expect(read('rgb(50% 50% 50%)')).toEqual({ r: 128, g: 128, b: 128, alpha: 1 });
    expect(read('rgb(29.6 143.5 +255)')).toEqual(dodgerBlue);
    expect(read('rgb(.3e2 1.44e2 255)')).toEqual(dodgerBlue);
    expect(read('rgb(255 none none / none)')).toEqual({ ...red, alpha: 0 });
  });

  it('clamps values outside their range and says so', () => {
    expect(read('rgb(300 -20 0 / 1.5)')).toEqual(red);
    expect(flags('rgb(300 -20 0 / 1.5)')).toEqual({ clamped: true, outOfGamut: false });
    expect(read('rgb(0 0 0 / -1)')).toEqual({ r: 0, g: 0, b: 0, alpha: 0 });
    expect(flags('rgb(255 0 0)')).toEqual({ clamped: false, outOfGamut: false });
  });
});

describe('parseColor: hsl() and hwb()', () => {
  it('reads hsl in both syntaxes', () => {
    expect(read('hsl(0 100% 50%)')).toEqual(red);
    expect(read('hsl(0, 100%, 50%)')).toEqual(red);
    expect(read('hsla(120, 100%, 25%, 0.25)')).toEqual({ r: 0, g: 128, b: 0, alpha: 0.25 });
    expect(read('hsl(209.6 100% 55.9%)')).toEqual(dodgerBlue);
    expect(read('hsl(0 0% 100%)')).toEqual({ r: 255, g: 255, b: 255, alpha: 1 });
    expect(notationOf('hsla(0 100% 50%)')).toBe('hsl');
  });

  it('reads hue units and wraps the hue', () => {
    const blue = read('hsl(240 100% 50%)');
    expect(read('hsl(240deg 100% 50%)')).toEqual(blue);
    expect(read('hsl(0.6666667turn 100% 50%)')).toEqual(blue);
    expect(read('hsl(4.18879rad 100% 50%)')).toEqual(blue);
    expect(read('hsl(266.6667grad 100% 50%)')).toEqual(blue);
    expect(read('hsl(600 100% 50%)')).toEqual(blue);
    expect(read('hsl(-120 100% 50%)')).toEqual(blue);
    expect(flags('hsl(-120 100% 50%)').clamped).toBe(false);
  });

  it('reads plain numbers for saturation and lightness as percentages', () => {
    expect(read('hsl(0 100 50)')).toEqual(red);
  });

  it('clamps saturation and lightness', () => {
    expect(read('hsl(0 150% 50%)')).toEqual(red);
    expect(flags('hsl(0 150% 50%)').clamped).toBe(true);
  });

  it('reads hwb, with grays when whiteness and blackness reach 100%', () => {
    expect(read('hwb(0 0% 0%)')).toEqual(red);
    expect(read('hwb(209.6 11.8% 0%)')).toEqual(dodgerBlue);
    expect(read('hwb(90 60% 60%)')).toEqual({ r: 128, g: 128, b: 128, alpha: 1 });
    expect(read('hwb(0 100% 0% / 0.1)')).toEqual({ r: 255, g: 255, b: 255, alpha: 0.1 });
  });
});

describe('parseColor: CMYK', () => {
  it('reads device-cmyk() with fractions or percentages, and cmyk() with commas', () => {
    expect(read('device-cmyk(0 1 1 0)')).toEqual(red);
    expect(read('device-cmyk(0% 100% 100% 0%)')).toEqual(red);
    expect(read('device-cmyk(0 0 0 1 / 0.5)')).toEqual({ r: 0, g: 0, b: 0, alpha: 0.5 });
    expect(read('cmyk(88.2%, 43.5%, 0%, 0%)')).toEqual(dodgerBlue);
    expect(read('cmyk(0%, 100%, 100%, 0%, 0.5)')).toEqual({ ...red, alpha: 0.5 });
    expect(notationOf('device-cmyk(0 1 1 0)')).toBe('cmyk');
  });

  it('clamps plain numbers above 1, which CSS reads as fractions', () => {
    expect(read('device-cmyk(0 100 100 0)')).toEqual(red);
    expect(flags('device-cmyk(0 100 100 0)').clamped).toBe(true);
  });
});

describe('parseColor: OKLab and OKLCH', () => {
  it('reads the published values of sRGB red', () => {
    // CSS Color 4 gives red as oklch(62.796% 0.25768 29.2339) and oklab(62.796% 0.22486 0.12585).
    expect(read('oklch(62.796% 0.25768 29.2339)')).toEqual(red);
    expect(read('oklab(62.796% 0.22486 0.12585)')).toEqual(red);
    expect(read('oklch(0.62796 0.25768 29.2339deg)')).toEqual(red);
  });

  it('reads white, black and percentages of the reference range', () => {
    expect(read('oklch(100% 0 0)')).toEqual({ r: 255, g: 255, b: 255, alpha: 1 });
    expect(read('oklab(0 0 0)')).toEqual({ r: 0, g: 0, b: 0, alpha: 1 });
    // 100% of a or b is 0.4.
    expect(read('oklab(62.796% 56.215% 31.4625%)')).toEqual(red);
    expect(read('oklch(62.796% 64.42% 29.2339 / 50%)')).toEqual({ ...red, alpha: 0.5 });
  });

  it('clips colors outside sRGB and says so', () => {
    const result = parseColor('oklch(70% 0.4 150)');
    expect(result.ok && result.outOfGamut).toBe(true);
    expect(result.ok && result.clamped).toBe(false);
    const inside = parseColor('oklch(70% 0.1 150)');
    expect(inside.ok && inside.outOfGamut).toBe(false);
  });

  it('clamps lightness and negative chroma', () => {
    expect(read('oklch(120% 0 0)')).toEqual({ r: 255, g: 255, b: 255, alpha: 1 });
    expect(flags('oklch(120% 0 0)').clamped).toBe(true);
    expect(read('oklch(50% -0.1 0)')).toEqual(read('oklch(50% 0 0)'));
  });
});

describe('parseColor: errors', () => {
  it('says nothing was typed', () => {
    expect(errorOf('')).toBe('Enter a color.');
    expect(errorOf('   ')).toBe('Enter a color.');
  });

  it('names what is wrong with an unfinished function', () => {
    expect(errorOf('rgb')).toBe('Type “(” and the values after rgb.');
    expect(errorOf('rgb(')).toBe('Missing “)” at the end.');
    expect(errorOf('rgb(30 144')).toBe('Missing “)” at the end.');
    expect(errorOf('rgb()')).toBe('rgb() takes 3 values and an optional alpha, but none were given.');
    expect(errorOf('rgb(30 144)')).toBe('rgb() takes 3 values and an optional alpha, but 2 were given.');
    expect(errorOf('rgb(30)')).toBe('rgb() takes 3 values and an optional alpha, but 1 was given.');
    expect(errorOf('rgb(1, 2, 3, 4, 5)')).toBe('rgb() takes 3 values and an optional alpha, but 5 were given.');
    expect(errorOf('device-cmyk(0 1 1)')).toBe(
      'device-cmyk() takes 4 values and an optional alpha, but 3 were given.',
    );
    expect(errorOf('rgb(30 144 255 / )')).toBe('Type the alpha after the slash.');
    expect(errorOf('rgb(30, 144, )')).toBe('A value is missing between two commas.');
  });

  it('names a bad value or separator', () => {
    expect(errorOf('rgb(30 abc 255)')).toBe('“abc” is not a number.');
    expect(errorOf('rgb(30 144 255 0.5)')).toBe('Put “/” before the alpha, as in rgb(30 144 255 / 0.5).');
    expect(errorOf('rgb(30, 144, 255 / 0.5)')).toBe('Use commas or a slash before the alpha, not both.');
    expect(errorOf('rgb(30, 144 255)')).toBe('Separate “144 255” with commas, like the other values.');
    expect(errorOf('rgb(30 144 255 / 1 / 1)')).toBe('Only one slash is allowed, before the alpha.');
    expect(errorOf('rgb(30 144 255 / 1 1)')).toBe('Only one value can follow the slash.');
    expect(errorOf('rgb(30deg 144 255)')).toBe('Only a hue can have the unit “deg”: “30deg”.');
    expect(errorOf('hsl(50% 100% 50%)')).toBe('A hue cannot be a percentage: “50%”.');
    expect(errorOf('rgb(1 2 3) x')).toBe('Unexpected “x” after “)”.');
    expect(errorOf('rgb(rgb(1 2 3))')).toBe('Only one pair of parentheses is allowed.');
  });

  it('names unsupported and unknown functions', () => {
    expect(errorOf('lab(50% 40 59)')).toBe(
      'lab() is not supported here. Use rgb(), hsl(), hwb(), oklch(), oklab() or device-cmyk().',
    );
    expect(errorOf('foo(1 2 3)')).toBe(
      'foo() is not a color function. Use rgb(), hsl(), hwb(), oklch(), oklab() or device-cmyk().',
    );
    expect(errorOf('30 144 255')).toBe(
      'Not a color. Type a hex code, a color name, or rgb(), hsl(), hwb(), oklch(), oklab() or device-cmyk().',
    );
  });
});

describe('formatting', () => {
  it('writes every notation', () => {
    expect(formatHex(dodgerBlue)).toBe('#1e90ff');
    expect(formatRgb(dodgerBlue)).toBe('rgb(30 144 255)');
    expect(formatRgb(dodgerBlue, true)).toBe('rgb(30, 144, 255)');
    expect(formatHsl(dodgerBlue)).toBe('hsl(209.6 100% 55.9%)');
    expect(formatHsl(dodgerBlue, true)).toBe('hsl(209.6, 100%, 55.9%)');
    expect(formatHwb(dodgerBlue)).toBe('hwb(209.6 11.8% 0%)');
    expect(formatCmyk(dodgerBlue)).toBe('device-cmyk(88.2% 43.5% 0% 0%)');
    expect(formatCmyk(dodgerBlue, true)).toBe('cmyk(88.2%, 43.5%, 0%, 0%)');
    expect(formatOklch(red)).toBe('oklch(62.8% 0.25768 29.23)');
    expect(formatOklab(red)).toBe('oklab(62.8% 0.22486 0.12585)');
  });

  it('writes alpha with a slash, or with the a-suffixed function and commas', () => {
    const half = { ...dodgerBlue, alpha: 0.5 };
    expect(formatHex(half)).toBe('#1e90ff80');
    expect(formatRgb(half)).toBe('rgb(30 144 255 / 0.5)');
    expect(formatRgb(half, true)).toBe('rgba(30, 144, 255, 0.5)');
    expect(formatHsl(half, true)).toBe('hsla(209.6, 100%, 55.9%, 0.5)');
    expect(formatHwb(half)).toBe('hwb(209.6 11.8% 0% / 0.5)');
    expect(formatOklch(half)).toMatch(/ \/ 0\.5\)$/);
    expect(formatCmyk(half, true)).toBe('cmyk(88.2%, 43.5%, 0%, 0%, 0.5)');
    expect(formatRgb({ ...red, alpha: 0.125 })).toBe('rgb(255 0 0 / 0.125)');
  });

  it('writes grays with hue 0 and no negative zeros', () => {
    const gray = { r: 128, g: 128, b: 128, alpha: 1 };
    expect(formatHsl(gray)).toBe('hsl(0 0% 50.2%)');
    expect(formatHwb(gray)).toBe('hwb(0 50.2% 49.8%)');
    expect(formatOklch(gray)).toBe('oklch(59.99% 0 0)');
    expect(formatOklab({ r: 255, g: 255, b: 255, alpha: 1 })).toBe('oklab(100% 0 0)');
    expect(formatCmyk({ r: 0, g: 0, b: 0, alpha: 1 })).toBe('device-cmyk(0% 0% 0% 100%)');
  });

  it('writes a color in the notation it was typed in', () => {
    expect(formatColor(dodgerBlue, 'hsl', true)).toBe('hsl(209.6, 100%, 55.9%)');
    expect(formatColor(dodgerBlue, 'named')).toBe('dodgerblue');
    expect(formatColor({ ...dodgerBlue, r: 31 }, 'named')).toBe('#1f90ff');
  });
});

describe('round trips', () => {
  const writers: Record<string, (color: Color) => string> = {
    hex: formatHex,
    rgb: (color) => formatRgb(color),
    'rgb with commas': (color) => formatRgb(color, true),
    hsl: (color) => formatHsl(color),
    'hsl with commas': (color) => formatHsl(color, true),
    hwb: formatHwb,
    cmyk: (color) => formatCmyk(color),
    'cmyk with commas': (color) => formatCmyk(color, true),
    oklch: formatOklch,
    oklab: formatOklab,
  };

  // Every channel value is used, and every pair of them along the cube's edges and diagonal.
  const samples: Color[] = [];
  for (let v = 0; v < 256; v++) {
    samples.push({ r: v, g: v, b: v, alpha: 1 });
    samples.push({ r: v, g: 255 - v, b: (v * 7) % 256, alpha: 1 });
    samples.push({ r: (v * 13) % 256, g: v, b: 255 - v, alpha: 1 });
    samples.push({ r: 255, g: v, b: 0, alpha: 1 });
  }
  for (let r = 0; r < 256; r += 15) {
    for (let g = 0; g < 256; g += 15) {
      for (let b = 0; b < 256; b += 15) samples.push({ r, g, b, alpha: 1 });
    }
  }

  it.each(Object.keys(writers))('reads %s output back as the same color', (name) => {
    const write = writers[name];
    for (const color of samples) {
      const result = parseColor(write(color));
      expect(result.ok && result.color).toEqual(color);
      expect(result.ok && (result.clamped || result.outOfGamut)).toBe(false);
    }
  });

  it('keeps alpha to three decimals, and every 8-bit hex alpha', () => {
    for (let thousandths = 0; thousandths <= 1000; thousandths++) {
      const color = { ...dodgerBlue, alpha: thousandths / 1000 };
      for (const name of Object.keys(writers).filter((key) => key !== 'hex')) {
        expect(read(writers[name](color))).toEqual(color);
      }
    }
    for (let a = 0; a < 256; a++) {
      const hex = `#1e90ff${a.toString(16).padStart(2, '0')}`;
      const color = read(hex);
      expect(formatHex(read(formatRgb(color)))).toBe(a === 255 ? '#1e90ff' : hex);
    }
  });

  it('gives the same output when an output is read again', () => {
    for (const color of samples.slice(0, 400)) {
      for (const write of Object.values(writers)) {
        const once = write(color);
        expect(write(read(once))).toBe(once);
      }
    }
  });
});

describe('contrast', () => {
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 0, g: 0, b: 0 };

  it('ranges from 1 to 21', () => {
    expect(contrastRatio({ r: 0, g: 0, b: 0, alpha: 1 }, white)).toBeCloseTo(21, 10);
    expect(contrastRatio({ r: 255, g: 255, b: 255, alpha: 1 }, white)).toBe(1);
    expect(contrastRatio(red, white)).toBeCloseTo(3.998, 3);
    expect(contrastRatio(red, black)).toBeCloseTo(5.252, 3);
  });

  it('blends a translucent color with the background first', () => {
    expect(contrastRatio({ r: 0, g: 0, b: 0, alpha: 0 }, white)).toBe(1);
    expect(contrastRatio({ r: 0, g: 0, b: 0, alpha: 0.5 }, white)).toBeCloseTo(
      contrastRatio({ r: 128, g: 128, b: 128, alpha: 1 }, white),
      1,
    );
  });

  it('rounds down, so a ratio is never shown as passing when it does not', () => {
    // #777777 on white is about 4.478:1; #767676 is the lightest gray that passes AA.
    const ratio = contrastRatio(read('#777'), white);
    expect(formatContrast(ratio)).toBe('4.47:1');
    expect(contrastLevel(ratio)).toBe('AA large');
    expect(contrastLevel(contrastRatio(read('#767676'), white))).toBe('AA');
    expect(formatContrast(21)).toBe('21.00:1');
    expect(formatContrast(4.499999)).toBe('4.49:1');
  });

  it('names the WCAG level met', () => {
    expect(contrastLevel(7)).toBe('AAA');
    expect(contrastLevel(6.99)).toBe('AA');
    expect(contrastLevel(4.5)).toBe('AA');
    expect(contrastLevel(3)).toBe('AA large');
    expect(contrastLevel(2.99)).toBe('Fails');
  });
});
