import { NAMED_COLORS } from './named-colors';
import { oklabToSrgb, srgbToOklab, toLinear } from './oklab';

/**
 * A color in sRGB. The channels are whole numbers from 0 to 255, as in a hex code, and alpha runs from 0 to 1 with at
 * most three decimals. Every notation is read into this form and written from it, so a result read back gives the
 * same color.
 */
export type Color = {
  r: number;
  g: number;
  b: number;
  alpha: number;
};

export type Notation = 'hex' | 'rgb' | 'hsl' | 'hwb' | 'cmyk' | 'oklch' | 'oklab' | 'named';

export const NOTATION_NAMES: Readonly<Record<Notation, string>> = {
  hex: 'Hex',
  rgb: 'RGB',
  hsl: 'HSL',
  hwb: 'HWB',
  cmyk: 'CMYK',
  oklch: 'OKLCH',
  oklab: 'OKLab',
  named: 'Color name',
};

export type ParseResult =
  | {
      ok: true;
      color: Color;
      notation: Notation;
      /** The input separated its values with commas, as in `rgba(255, 0, 0, 0.5)`. */
      commas: boolean;
      /** A value was outside its range, such as `rgb(300 0 0)`, and was clamped to it. */
      clamped: boolean;
      /** The color lies outside sRGB, as many OKLCH colors do, and each channel was clipped to 0 to 255. */
      outOfGamut: boolean;
    }
  | { ok: false; error: string };

/**
 * How far, in steps of 1/255, a channel can fall outside 0 to 255 before a color counts as outside sRGB: a channel
 * that still rounds into range is not reported. The rounding in this tool's OKLCH and OKLab output stays within it.
 */
const GAMUT_TOLERANCE = 0.5;

const SUPPORTED = 'rgb(), hsl(), hwb(), oklch(), oklab() or device-cmyk()';

// ---------------------------------------------------------------------------------------------------------------------
// Reading

/** Reads a color in any of the supported notations. Leading and trailing spaces are ignored; case does not matter. */
export function parseColor(input: string): ParseResult {
  const text = input.trim();
  if (text === '') return fail('Enter a color.');
  if (text.startsWith('#') || /^[0-9a-f]+$/i.test(text)) return parseHex(text);

  if (/\(.*\(/s.test(text)) return fail('Only one pair of parentheses is allowed.');
  const call = /^([a-z-]+)\s*\(([^()]*)(\)?)\s*(.*)$/is.exec(text);
  if (call) {
    const [, name, body, close, rest] = call;
    if (!close) return fail('Missing “)” at the end.');
    if (rest !== '') return fail(`Unexpected “${rest}” after “)”.`);
    return parseFunction(name.toLowerCase(), body);
  }

  if (/^[a-z-]+$/i.test(text)) {
    const name = text.toLowerCase();
    if (FUNCTIONS[name]) return fail(`Type “(” and the values after ${name}.`);
    return parseName(name);
  }
  return fail(`Not a color. Type a hex code, a color name, or ${SUPPORTED}.`);
}

function fail(error: string): ParseResult {
  return { ok: false, error };
}

function parseHex(text: string): ParseResult {
  const digits = text.startsWith('#') ? text.slice(1) : text;
  if (digits === '') return fail('Type the hex digits after “#”.');
  const bad = /[^0-9a-f]/i.exec(digits);
  if (bad) return fail(`“${bad[0]}” is not a hex digit.`);
  if (![3, 4, 6, 8].includes(digits.length)) {
    return fail(`A hex color has 3, 4, 6 or 8 digits, not ${digits.length}.`);
  }
  const pairs =
    digits.length <= 4 ? [...digits].map((digit) => digit + digit) : (digits.match(/../g) as string[]);
  const [r, g, b, a = 'ff'] = pairs.map((pair) => pair.toLowerCase());
  return {
    ok: true,
    color: { r: parseInt(r, 16), g: parseInt(g, 16), b: parseInt(b, 16), alpha: roundAlpha(parseInt(a, 16) / 255) },
    notation: 'hex',
    commas: false,
    clamped: false,
    outOfGamut: false,
  };
}

function parseName(name: string): ParseResult {
  const ok = { ok: true, notation: 'named', commas: false, clamped: false, outOfGamut: false } as const;
  if (name === 'transparent') return { ...ok, color: { r: 0, g: 0, b: 0, alpha: 0 } };
  const hex = NAMED_COLORS[name];
  if (hex === undefined) return fail(`“${name}” is not a CSS color name.`);
  const parsed = parseHex(hex);
  return parsed.ok ? { ...ok, color: parsed.color } : parsed;
}

/** How a function's values are read: their count, and what each one means. */
type Kind = 'channel' | 'percent' | 'hue' | 'fraction' | 'lightness' | 'axis' | 'chroma';

const FUNCTIONS: Readonly<Record<string, { notation: Notation; kinds: readonly Kind[] }>> = {
  rgb: { notation: 'rgb', kinds: ['channel', 'channel', 'channel'] },
  rgba: { notation: 'rgb', kinds: ['channel', 'channel', 'channel'] },
  hsl: { notation: 'hsl', kinds: ['hue', 'percent', 'percent'] },
  hsla: { notation: 'hsl', kinds: ['hue', 'percent', 'percent'] },
  hwb: { notation: 'hwb', kinds: ['hue', 'percent', 'percent'] },
  'device-cmyk': { notation: 'cmyk', kinds: ['fraction', 'fraction', 'fraction', 'fraction'] },
  cmyk: { notation: 'cmyk', kinds: ['fraction', 'fraction', 'fraction', 'fraction'] },
  oklab: { notation: 'oklab', kinds: ['lightness', 'axis', 'axis'] },
  oklch: { notation: 'oklch', kinds: ['lightness', 'chroma', 'hue'] },
};

/** The range each kind of value is clamped to, in the units `readValue` returns. Hues wrap instead. */
const RANGES: Readonly<Record<Kind, readonly [number, number]>> = {
  channel: [0, 255],
  percent: [0, 100],
  hue: [-Infinity, Infinity],
  fraction: [0, 1],
  lightness: [0, 1],
  axis: [-Infinity, Infinity],
  chroma: [0, Infinity],
};

function parseFunction(name: string, body: string): ParseResult {
  const fn = FUNCTIONS[name];
  if (!fn) {
    if (['lab', 'lch', 'color', 'color-mix', 'light-dark'].includes(name)) {
      return fail(`${name}() is not supported here. Use ${SUPPORTED}.`);
    }
    return fail(`${name}() is not a color function. Use ${SUPPORTED}.`);
  }

  const split = splitValues(body);
  if (typeof split === 'string') return fail(split);
  const { commas } = split;
  let { values, alpha } = split;
  const count = fn.kinds.length;
  if (commas && values.length === count + 1) {
    // With commas, the alpha is simply the last value.
    alpha = values[count];
    values = values.slice(0, count);
  } else if (!commas && alpha === undefined && values.length === count + 1) {
    return fail(`Put “/” before the alpha, as in ${name}(${values.slice(0, count).join(' ')} / ${values[count]}).`);
  }
  if (values.length !== count) {
    const what = values.length === 0 ? 'none' : String(values.length);
    return fail(`${name}() takes ${count} values and an optional alpha, but ${what} ${values.length === 1 ? 'was' : 'were'} given.`);
  }

  let clamped = false;
  const numbers: number[] = [];
  for (const [index, token] of values.entries()) {
    const kind = fn.kinds[index];
    const value = readValue(token, kind);
    if (typeof value === 'string') return fail(value);
    const [min, max] = RANGES[kind];
    if (value < min || value > max) clamped = true;
    numbers.push(Math.min(max, Math.max(min, value)));
  }

  let alphaValue = 1;
  if (alpha !== undefined) {
    const value = readValue(alpha, 'alpha');
    if (typeof value === 'string') return fail(value);
    if (value < 0 || value > 1) clamped = true;
    alphaValue = Math.min(1, Math.max(0, value));
  }

  // Rounded to millionths first, so that a value such as 127.49999999999999 from 50% rounds as 127.5 does.
  const scaled = toSrgb(fn.notation, numbers).map((channel) => Math.round(channel * 255 * 1e6) / 1e6);
  const outOfGamut = scaled.some((channel) => channel < -GAMUT_TOLERANCE || channel > 255 + GAMUT_TOLERANCE);
  const [r, g, b] = scaled.map((channel) => Math.min(255, Math.max(0, Math.round(channel))));
  return {
    ok: true,
    color: { r, g, b, alpha: roundAlpha(alphaValue) },
    notation: fn.notation,
    commas,
    clamped,
    outOfGamut,
  };
}

/**
 * Splits a function's arguments. Values are separated either by commas, as in `rgba(255, 0, 0, 0.5)`, or by spaces
 * with the alpha after a slash, as in `rgb(255 0 0 / 0.5)`.
 */
function splitValues(body: string): { values: string[]; alpha?: string; commas: boolean } | string {
  const text = body.trim();
  if (text === '') return { values: [], commas: false };

  if (text.includes(',')) {
    if (text.includes('/')) return 'Use commas or a slash before the alpha, not both.';
    const parts = text.split(',').map((part) => part.trim());
    if (parts.some((part) => part === '')) return 'A value is missing between two commas.';
    const spaced = parts.find((part) => /\s/.test(part));
    if (spaced) return `Separate “${spaced}” with commas, like the other values.`;
    return { values: parts, commas: true };
  }

  const halves = text.split('/');
  if (halves.length > 2) return 'Only one slash is allowed, before the alpha.';
  const values = halves[0].trim().split(/\s+/).filter(Boolean);
  if (halves.length === 1) return { values, commas: false };
  const alpha = halves[1].trim();
  if (alpha === '') return 'Type the alpha after the slash.';
  if (/\s/.test(alpha)) return 'Only one value can follow the slash.';
  return { values, alpha, commas: false };
}

const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/i;

/** Reads one value. Returns the number in the unit used inside this module for its kind, or an error. */
function readValue(token: string, kind: Kind | 'alpha'): number | string {
  if (token.toLowerCase() === 'none') return 0;
  const match = NUMBER.exec(token);
  if (!match) return `“${token}” is not a number.`;
  const number = Number(match[1]);
  const unit = (match[2] ?? '').toLowerCase();
  const isAngle = ['deg', 'grad', 'rad', 'turn'].includes(unit);

  if (kind === 'hue') {
    if (unit === '%') return `A hue cannot be a percentage: “${token}”.`;
    const degrees =
      unit === 'turn' ? number * 360 : unit === 'rad' ? (number * 180) / Math.PI : unit === 'grad' ? number * 0.9 : number;
    return ((degrees % 360) + 360) % 360;
  }
  if (isAngle) return `Only a hue can have the unit “${unit}”: “${token}”.`;

  const percent = unit === '%';
  switch (kind) {
    case 'channel':
      return percent ? (number * 255) / 100 : number;
    case 'percent':
      return number;
    case 'fraction':
    case 'alpha':
    case 'lightness':
      return percent ? number / 100 : number;
    case 'axis':
    case 'chroma':
      return percent ? (number / 100) * 0.4 : number;
  }
}

/** The values of a function, as read by `readValue` and clamped, to sRGB components from 0 to 1. */
function toSrgb(notation: Notation, [x, y, z, w]: number[]): readonly [number, number, number] {
  switch (notation) {
    case 'rgb':
      return [x / 255, y / 255, z / 255];
    case 'hsl':
      return hslToSrgb(x, y / 100, z / 100);
    case 'hwb':
      return hwbToSrgb(x, y / 100, z / 100);
    case 'cmyk':
      return [(1 - x) * (1 - w), (1 - y) * (1 - w), (1 - z) * (1 - w)];
    case 'oklab':
      return oklabToSrgb([x, y, z]);
    case 'oklch': {
      const radians = (z * Math.PI) / 180;
      return oklabToSrgb([x, y * Math.cos(radians), y * Math.sin(radians)]);
    }
    default:
      throw new Error(`No function for ${notation}`);
  }
}

/** HSL to sRGB, as in CSS Color 4 section 7.1. Hue in degrees, saturation and lightness from 0 to 1. */
function hslToSrgb(hue: number, saturation: number, lightness: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const a = saturation * Math.min(lightness, 1 - lightness);
    return lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** HWB to sRGB, as in CSS Color 4 section 8.1. Whiteness and blackness from 0 to 1. */
function hwbToSrgb(hue: number, white: number, black: number): [number, number, number] {
  if (white + black >= 1) {
    const gray = white / (white + black);
    return [gray, gray, gray];
  }
  const [r, g, b] = hslToSrgb(hue, 1, 0.5);
  return [r * (1 - white - black) + white, g * (1 - white - black) + white, b * (1 - white - black) + white];
}

function roundAlpha(alpha: number): number {
  return Math.round(alpha * 1000) / 1000;
}

// ---------------------------------------------------------------------------------------------------------------------
// Writing

/**
 * Decimals kept in each output. They are the fewest for which every one of the 16,777,216 opaque colors reads back
 * as itself and writes the same text again (checked once over all of them; `color.test.ts` checks a sample). Hues
 * need a decimal, OKLab and OKLCH lightness two, and the OKLab axes and OKLCH chroma five.
 */
const DECIMALS = {
  hue: 1,
  percent: 1,
  cmyk: 1,
  okLightness: 2,
  okAxis: 5,
  okHue: 2,
} as const;

/** A number with at most `decimals` decimals, without trailing zeros, and never `-0`. */
function formatNumber(value: number, decimals: number): string {
  const rounded = Number(value.toFixed(decimals));
  return String(rounded === 0 ? 0 : rounded);
}

function formatAlpha(alpha: number): string {
  return formatNumber(alpha, 3);
}

function hex2(value: number): string {
  return value.toString(16).padStart(2, '0');
}

/** `#rrggbb`, or `#rrggbbaa` if the color is not opaque. Hex keeps alpha in steps of 1/255. */
export function formatHex({ r, g, b, alpha }: Color): string {
  const a = Math.round(alpha * 255);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 255 ? hex2(a) : ''}`;
}

/** Writes the values of a function, with spaces and a slash, or with commas as older CSS wants. */
function formatFunction(name: string, values: string[], alpha: number, commas: boolean): string {
  if (commas) {
    return alpha < 1 ? `${name}a(${[...values, formatAlpha(alpha)].join(', ')})` : `${name}(${values.join(', ')})`;
  }
  return `${name}(${values.join(' ')}${alpha < 1 ? ` / ${formatAlpha(alpha)}` : ''})`;
}

export function formatRgb(color: Color, commas = false): string {
  return formatFunction('rgb', [color.r, color.g, color.b].map(String), color.alpha, commas);
}

/** Hue in degrees from 0 to 360, saturation and lightness in percent. Grays have hue 0. */
export function toHsl({ r, g, b }: Color): { hue: number; saturation: number; lightness: number } {
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  return { hue: hueOf(red, green, blue), saturation: saturation * 100, lightness: lightness * 100 };
}

function hueOf(red: number, green: number, blue: number): number {
  const max = Math.max(red, green, blue);
  const delta = max - Math.min(red, green, blue);
  if (delta === 0) return 0;
  let hue: number;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return hue * 60;
}

/** A hue rounded for output, with 360 written as 0. */
function formatHue(hue: number, decimals: number): string {
  const text = formatNumber(hue, decimals);
  return text === '360' ? '0' : text;
}

export function formatHsl(color: Color, commas = false): string {
  const { hue, saturation, lightness } = toHsl(color);
  const values = [
    formatHue(hue, DECIMALS.hue),
    `${formatNumber(saturation, DECIMALS.percent)}%`,
    `${formatNumber(lightness, DECIMALS.percent)}%`,
  ];
  return formatFunction('hsl', values, color.alpha, commas);
}

export function formatHwb(color: Color): string {
  const { r, g, b } = color;
  const hue = hueOf(r / 255, g / 255, b / 255);
  const white = (Math.min(r, g, b) / 255) * 100;
  const black = (1 - Math.max(r, g, b) / 255) * 100;
  const values = [
    formatHue(hue, DECIMALS.hue),
    `${formatNumber(white, DECIMALS.percent)}%`,
    `${formatNumber(black, DECIMALS.percent)}%`,
  ];
  return formatFunction('hwb', values, color.alpha, false);
}

/** Cyan, magenta, yellow and black from 0 to 100, by the naive formula with no color profile. */
export function toCmyk({ r, g, b }: Color): [number, number, number, number] {
  const max = Math.max(r, g, b) / 255;
  const black = 1 - max;
  if (max === 0) return [0, 0, 0, 100];
  return [((max - r / 255) / max) * 100, ((max - g / 255) / max) * 100, ((max - b / 255) / max) * 100, black * 100];
}

export function formatCmyk(color: Color, commas = false): string {
  const values = toCmyk(color).map((value) => `${formatNumber(value, DECIMALS.cmyk)}%`);
  // cmyk() with commas is not CSS but is widely written; it has no cmyka() form.
  if (commas) return `cmyk(${[...values, ...(color.alpha < 1 ? [formatAlpha(color.alpha)] : [])].join(', ')})`;
  return formatFunction('device-cmyk', values, color.alpha, false);
}

export function toOklab({ r, g, b }: Color): readonly [number, number, number] {
  return srgbToOklab([r / 255, g / 255, b / 255]);
}

export function formatOklab(color: Color): string {
  const [lightness, a, b] = toOklab(color);
  const values = [
    `${formatNumber(lightness * 100, DECIMALS.okLightness)}%`,
    formatNumber(a, DECIMALS.okAxis),
    formatNumber(b, DECIMALS.okAxis),
  ];
  return formatFunction('oklab', values, color.alpha, false);
}

export function formatOklch(color: Color): string {
  const [lightness, a, b] = toOklab(color);
  const chroma = Math.hypot(a, b);
  // The spec treats the hue of a chroma this small as powerless; 0 is written for it.
  const hue = chroma <= 0.000004 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const values = [
    `${formatNumber(lightness * 100, DECIMALS.okLightness)}%`,
    formatNumber(chroma, DECIMALS.okAxis),
    formatHue(hue, DECIMALS.okHue),
  ];
  return formatFunction('oklch', values, color.alpha, false);
}

const NAMES_BY_HEX: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const [name, hex] of Object.entries(NAMED_COLORS)) {
    map.set(hex, [...(map.get(hex) ?? []), name]);
  }
  return map;
})();

/** The CSS names of the color, if it is exactly a named color. Some colors have two, such as aqua and cyan. */
export function colorNames(color: Color): readonly string[] {
  if (color.alpha === 0 && color.r === 0 && color.g === 0 && color.b === 0) return ['transparent'];
  if (color.alpha !== 1) return [];
  return NAMES_BY_HEX.get(formatHex(color)) ?? [];
}

/** Writes the color in the given notation. A color with no name is written in hex. */
export function formatColor(color: Color, notation: Notation, commas = false): string {
  switch (notation) {
    case 'hex':
      return formatHex(color);
    case 'rgb':
      return formatRgb(color, commas);
    case 'hsl':
      return formatHsl(color, commas);
    case 'hwb':
      return formatHwb(color);
    case 'cmyk':
      return formatCmyk(color, commas);
    case 'oklab':
      return formatOklab(color);
    case 'oklch':
      return formatOklch(color);
    case 'named':
      return colorNames(color)[0] ?? formatHex(color);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Contrast

/** Relative luminance as defined by WCAG 2, from 0 for black to 1 for white. */
export function relativeLuminance({ r, g, b }: Pick<Color, 'r' | 'g' | 'b'>): number {
  return 0.2126 * toLinear(r / 255) + 0.7152 * toLinear(g / 255) + 0.0722 * toLinear(b / 255);
}

/**
 * The WCAG 2 contrast ratio, from 1 to 21, of the color drawn over an opaque background. A translucent color is first
 * blended with the background, as it would be on screen.
 */
export function contrastRatio(color: Color, background: Pick<Color, 'r' | 'g' | 'b'>): number {
  const blend = (front: number, back: number) => front * color.alpha + back * (1 - color.alpha);
  const shown = { r: blend(color.r, background.r), g: blend(color.g, background.g), b: blend(color.b, background.b) };
  const [lighter, darker] = [relativeLuminance(shown), relativeLuminance(background)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** The ratio written as `4.53:1`, rounded down so that a ratio just under a threshold never shows as meeting it. */
export function formatContrast(ratio: number): string {
  return `${(Math.floor(ratio * 100 + 1e-9) / 100).toFixed(2)}:1`;
}

/** The WCAG 2 levels a ratio meets for text: AAA (7:1), AA (4.5:1), or AA for large text only (3:1). */
export function contrastLevel(ratio: number): 'AAA' | 'AA' | 'AA large' | 'Fails' {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA large';
  return 'Fails';
}
