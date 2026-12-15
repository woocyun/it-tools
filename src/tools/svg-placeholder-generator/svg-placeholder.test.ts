import { base64ToBytes } from '@/encoding/base64';
import { utf8Decode } from '@/encoding/utf8';
import { parseXml } from '@/xml/parse';
import type { XmlElement } from '@/xml/types';

import {
  autoFontSize,
  base64DataUri,
  cleanText,
  imgTag,
  MAX_SIZE,
  type Placeholder,
  percentDataUri,
  placeholderSvg,
  readColor,
  readPixels,
  sizeLabel,
} from './svg-placeholder';

const GREY = { r: 204, g: 204, b: 204, alpha: 1 };
const DARK = { r: 51, g: 51, b: 51, alpha: 1 };

function options(overrides: Partial<Placeholder> = {}): Placeholder {
  return { width: 300, height: 150, background: GREY, foreground: DARK, text: '300\u00d7150', fontSize: null, radius: 0, ...overrides };
}

function root(svg: string): XmlElement {
  const result = parseXml(svg);
  if (!result.ok || !result.document) throw new Error(`Not well-formed: ${svg}`);
  expect(result.warnings).toEqual([]);
  return result.document.root;
}

function attribute(element: XmlElement, name: string): string | undefined {
  return element.attributes.find((item) => item.name === name)?.value;
}

function child(element: XmlElement, name: string): XmlElement | undefined {
  return element.children.find((item): item is XmlElement => item.type === 'element' && item.name === name);
}

function textOf(element: XmlElement): string {
  return element.children.map((item) => (item.type === 'text' ? item.value : '')).join('');
}

describe('placeholderSvg', () => {
  it('writes minimal, well-formed SVG', () => {
    const svg = placeholderSvg(options());
    expect(svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150" viewBox="0 0 300 150">' +
        '<rect width="300" height="150" fill="#cccccc"/>' +
        '<text x="150" y="75" dy="0.35em" text-anchor="middle" font-family="sans-serif" font-size="50" fill="#333333">' +
        '300\u00d7150</text></svg>',
    );
    const svgElement = root(svg);
    expect(svgElement.name).toBe('svg');
    expect(attribute(svgElement, 'xmlns')).toBe('http://www.w3.org/2000/svg');
    expect(attribute(svgElement, 'viewBox')).toBe('0 0 300 150');
  });

  it('escapes the text', () => {
    const text = '<b>Tom & "Jerry"</b> ]]>';
    const svg = placeholderSvg(options({ text }));
    expect(svg).not.toContain('<b>');
    expect(textOf(child(root(svg), 'text')!)).toBe(text);
  });

  it('drops characters XML cannot hold and joins lines', () => {
    expect(cleanText('a\u0000b\u0008c\nd\r\ne\uffff')).toBe('abc d e');
    const svg = placeholderSvg(options({ text: 'one\ntwo\u0001' }));
    expect(textOf(child(root(svg), 'text')!)).toBe('one two');
  });

  it('leaves the text out when there is none', () => {
    expect(placeholderSvg(options({ text: '' }))).not.toContain('<text');
    expect(placeholderSvg(options({ text: '   ' }))).not.toContain('<text');
  });

  it('rounds the corners, at most to a pill', () => {
    expect(attribute(child(root(placeholderSvg(options({ radius: 12 }))), 'rect')!, 'rx')).toBe('12');
    expect(attribute(child(root(placeholderSvg(options({ radius: 500 }))), 'rect')!, 'rx')).toBe('75');
    expect(placeholderSvg(options({ radius: 0 }))).not.toContain('rx=');
  });

  it('writes see-through colors with an opacity', () => {
    const svg = placeholderSvg(options({ background: { r: 255, g: 0, b: 0, alpha: 0.5 } }));
    const rect = child(root(svg), 'rect')!;
    expect(attribute(rect, 'fill')).toBe('#ff0000');
    expect(attribute(rect, 'fill-opacity')).toBe('0.5');
  });

  it('uses a font size that was given', () => {
    expect(attribute(child(root(placeholderSvg(options({ fontSize: 13 }))), 'text')!, 'font-size')).toBe('13');
  });

  it('centres the text on odd sizes', () => {
    const text = child(root(placeholderSvg(options({ width: 301, height: 151 }))), 'text')!;
    expect(attribute(text, 'x')).toBe('150.5');
    expect(attribute(text, 'y')).toBe('75.5');
  });
});

describe('autoFontSize', () => {
  it('fits a long text to the width', () => {
    // 20 characters at 0.6 em into 80% of 300 pixels.
    expect(autoFontSize('a'.repeat(20), 300, 300)).toBe(20);
  });

  it('keeps a short text under a third of the height', () => {
    expect(autoFontSize('A', 1000, 90)).toBe(30);
  });

  it('counts wide characters as one em', () => {
    expect(autoFontSize('\u6f22\u5b57', 100, 1000)).toBe(40);
    expect(autoFontSize('\u{1f468}\u200d\u{1f469}\u200d\u{1f467}', 100, 1000)).toBe(80);
  });

  it('never goes below one pixel', () => {
    expect(autoFontSize('x'.repeat(1000), 1, 1)).toBe(1);
  });

  it('keeps the default text inside the image', () => {
    for (const [width, height] of [
      [300, 150],
      [1920, 1080],
      [40, 10_000],
      [10_000, 1],
    ]) {
      const text = sizeLabel(width, height);
      expect(autoFontSize(text, width, height) * text.length * 0.6).toBeLessThanOrEqual(width);
    }
  });
});

describe('data URIs', () => {
  const svg = placeholderSvg(options({ text: 'Caf\u00e9 #1 & 100% \u{1f600}' }));

  it('percent-encodes the markup so it decodes back', () => {
    const uri = percentDataUri(svg);
    expect(uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    const data = uri.slice(uri.indexOf(',') + 1);
    expect(data).not.toMatch(/[<>"#\s%](?![0-9A-F]{2})/);
    expect(decodeURIComponent(data)).toBe(svg);
  });

  it('encodes the markup in Base64 so it decodes back', () => {
    const uri = base64DataUri(svg);
    expect(uri.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const bytes = base64ToBytes(uri.slice(uri.indexOf(',') + 1));
    expect(bytes.ok && utf8Decode(bytes.bytes)).toBe(svg);
  });

  it('writes an img element whose src decodes back', () => {
    const tag = imgTag(svg, 300, 150, 'A "quoted" <alt>');
    const img = root(tag.replace(/>$/, '/>'));
    expect(img.name).toBe('img');
    const src = attribute(img, 'src')!;
    expect(decodeURIComponent(src.slice(src.indexOf(',') + 1))).toBe(svg);
    expect(attribute(img, 'alt')).toBe('A "quoted" <alt>');
    expect(attribute(img, 'width')).toBe('300');
    expect(attribute(img, 'height')).toBe('150');
  });
});

describe('readPixels', () => {
  it('reads whole numbers in range', () => {
    expect(readPixels('640', 'Width')).toEqual({ ok: true, value: 640 });
    expect(readPixels(' 1 ', 'Width')).toEqual({ ok: true, value: 1 });
    expect(readPixels(String(MAX_SIZE), 'Width')).toEqual({ ok: true, value: MAX_SIZE });
    expect(readPixels('0', 'Radius', 0)).toEqual({ ok: true, value: 0 });
  });

  it('refuses empty, zero, negative, fractional and oversized values', () => {
    expect(readPixels('', 'Width')).toEqual({ ok: false, error: 'Enter a width.' });
    expect(readPixels('0', 'Width')).toEqual({ ok: false, error: 'Width must be at least 1.' });
    expect(readPixels('-5', 'Height')).toEqual({ ok: false, error: 'Height must be at least 1.' });
    expect(readPixels('1.5', 'Width')).toEqual({ ok: false, error: 'Width must be a whole number of pixels.' });
    expect(readPixels('abc', 'Width')).toEqual({ ok: false, error: 'Width must be a whole number of pixels.' });
    expect(readPixels('10001', 'Width')).toEqual({ ok: false, error: 'Width can be at most 10,000.' });
  });
});

describe('readColor', () => {
  it('reads any CSS color', () => {
    expect(readColor('rebeccapurple', 'Background')).toEqual({ ok: true, value: { r: 102, g: 51, b: 153, alpha: 1 } });
    expect(readColor('hsl(0 100% 50% / 50%)', 'Background')).toEqual({
      ok: true,
      value: { r: 255, g: 0, b: 0, alpha: 0.5 },
    });
  });

  it('names the color in its message', () => {
    const result = readColor('nope', 'Text color');
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.startsWith('Text color: ')).toBe(true);
  });
});
