import type { BundledFont } from './font-table';
import { parseFigFont, type FigFont } from './figlet';

/** The bundled fonts' ids and names, for choosing one before any font is loaded. */
export const FONT_CHOICES = [
  { value: 'standard', label: 'Standard' },
  { value: 'big', label: 'Big' },
  { value: 'slant', label: 'Slant' },
  { value: 'small', label: 'Small' },
  { value: 'small-slant', label: 'Small Slant' },
  { value: 'shadow', label: 'Shadow' },
  { value: 'block', label: 'Block' },
  { value: 'lean', label: 'Lean' },
  { value: 'script', label: 'Script' },
  { value: 'mini', label: 'Mini' },
] as const;

export type FontId = (typeof FONT_CHOICES)[number]['value'];

let table: readonly BundledFont[] | undefined;
const parsed = new Map<string, FigFont>();

/**
 * The bundled fonts, read from the generated module the first time they are needed. A `require` here (instead of an
 * import at the top) keeps the module from running until then.
 */
export function bundledFonts(): readonly BundledFont[] {
  if (!table) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    table = (require('./font-table') as { FONTS: readonly BundledFont[] }).FONTS;
  }
  return table;
}

/** A bundled font, parsed the first time it is used. */
export function loadFont(id: FontId): FigFont {
  let font = parsed.get(id);
  if (!font) {
    const bundled = bundledFonts().find((entry) => entry.id === id);
    if (!bundled) throw new Error(`No bundled font ${id}`);
    font = parseFigFont(bundled.flf);
    parsed.set(id, font);
  }
  return font;
}
