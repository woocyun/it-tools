import { type Color, parseColor } from '@/color/color';
import { bytesToBase64 } from '@/encoding/base64';
import { utf8Encode } from '@/encoding/utf8';
import { graphemes } from '@/text/graphemes';
import { escapeAttribute, escapeText } from '@/xml/escape';
import { ILLEGAL_CHARACTER } from '@/xml/names';

/** The largest width, height, font size or corner radius accepted, in pixels. */
export const MAX_SIZE = 10_000;

export const SIZE_PRESETS = [
  { width: 300, height: 150 },
  { width: 640, height: 480 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 512, height: 512 },
] as const;

export type Placeholder = {
  width: number;
  height: number;
  background: Color;
  foreground: Color;
  /** The text in the middle. Empty for none. */
  text: string;
  /** In pixels, or null to fit the text to the image. */
  fontSize: number | null;
  /** Corner radius in pixels. 0 for square corners. */
  radius: number;
};

export type Reading<T> = { ok: true; value: T } | { ok: false; error: string };

const MULTIPLY = '\u00d7';

/** The default text: the size, as in `300x150`. */
export function sizeLabel(width: number, height: number): string {
  return `${width}${MULTIPLY}${height}`;
}

/**
 * Reads a whole number of pixels from 1 (or `min`) to `MAX_SIZE`. `name` names the value in the message, such as
 * "Width".
 */
export function readPixels(input: string, name: string, min = 1): Reading<number> {
  const text = input.trim();
  if (text === '') return { ok: false, error: `Enter a ${name.toLowerCase()}.` };
  if (!/^[+-]?\d+$/.test(text)) return { ok: false, error: `${name} must be a whole number of pixels.` };
  const value = Number(text);
  if (value < min) return { ok: false, error: `${name} must be at least ${min}.` };
  if (value > MAX_SIZE) return { ok: false, error: `${name} can be at most ${MAX_SIZE.toLocaleString('en-US')}.` };
  return { ok: true, value };
}

/** Reads any CSS color the color converter reads. */
export function readColor(input: string, name: string): Reading<Color> {
  const result = parseColor(input);
  if (!result.ok) return { ok: false, error: `${name}: ${result.error}` };
  return { ok: true, value: result.color };
}

/** Line breaks become spaces, and characters XML cannot hold are dropped. */
export function cleanText(text: string): string {
  return text.replace(/[\r\n\t]+/g, ' ').replace(new RegExp(ILLEGAL_CHARACTER.source, 'gu'), '');
}

/**
 * The width of the text in ems, estimated for a sans-serif font: about 0.6 em for most characters and 1 em for the
 * wide ones of East Asian scripts and emoji.
 */
export function estimateEms(text: string): number {
  let ems = 0;
  for (const cluster of graphemes(text)) {
    const codePoint = cluster.codePointAt(0) ?? 0;
    ems += codePoint >= 0x1100 && !(codePoint >= 0x2000 && codePoint < 0x2e80) ? 1 : 0.6;
  }
  return ems;
}

/** A font size that fits the text into 80% of the width and keeps it under a third of the height. */
export function autoFontSize(text: string, width: number, height: number): number {
  const ems = estimateEms(text);
  const byHeight = height / 3;
  const byWidth = ems === 0 ? byHeight : (width * 0.8) / ems;
  return Math.max(1, Math.floor(Math.min(byWidth, byHeight)));
}

function hex2(value: number): string {
  return value.toString(16).padStart(2, '0');
}

/** A fill as `#rrggbb`, with a separate opacity attribute when it is not opaque, as SVG 1.1 readers expect. */
function paint(attribute: 'fill', { r, g, b, alpha }: Color): string {
  const fill = `${attribute}="#${hex2(r)}${hex2(g)}${hex2(b)}"`;
  return alpha < 1 ? `${fill} ${attribute}-opacity="${Number(alpha.toFixed(3))}"` : fill;
}

/** Whole numbers as they are; other numbers with at most two decimals. */
function number(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** The SVG markup, on one line. */
export function placeholderSvg(options: Placeholder): string {
  const { width, height, background, foreground } = options;
  const text = cleanText(options.text);
  const radius = Math.min(options.radius, width / 2, height / 2);
  const corners = radius > 0 ? ` rx="${number(radius)}"` : '';
  let svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}"${corners} ${paint('fill', background)}/>`;
  if (text.trim() !== '') {
    const fontSize = options.fontSize ?? autoFontSize(text, width, height);
    svg +=
      `<text x="${number(width / 2)}" y="${number(height / 2)}" dy="0.35em" text-anchor="middle"` +
      ` font-family="sans-serif" font-size="${fontSize}" ${paint('fill', foreground)}>${escapeText(text)}</text>`;
  }
  return `${svg}</svg>`;
}

/** Characters kept as they are in the percent-encoded data URI, so that it stays readable. */
const KEPT = /%(?:2C|2F|3A|3B|3D|40)/g;

/** A `data:` URI with the markup percent-encoded as UTF-8. */
export function percentDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replace(KEPT, decodeURIComponent)}`;
}

/** A `data:` URI with the markup in Base64. */
export function base64DataUri(svg: string): string {
  return `data:image/svg+xml;base64,${bytesToBase64(utf8Encode(svg))}`;
}

/** An HTML `<img>` element showing the image from the percent-encoded data URI. */
export function imgTag(svg: string, width: number, height: number, alt: string): string {
  return `<img src="${escapeAttribute(percentDataUri(svg))}" width="${width}" height="${height}" alt="${escapeAttribute(cleanText(alt))}">`;
}
