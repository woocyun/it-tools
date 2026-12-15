import type { Tool } from '../types';
import { ColorConverterScreen } from './screen';

export const colorConverter: Tool = {
  id: 'color-converter',
  name: 'Color converter',
  category: 'converter',
  summary: 'Convert hex, RGB, HSL, OKLCH and more',
  keywords: [
    'colour',
    'hex',
    'rgb',
    'rgba',
    'hsl',
    'hsla',
    'hwb',
    'cmyk',
    'oklch',
    'oklab',
    'css',
    'named',
    'alpha',
    'transparency',
    'contrast',
    'wcag',
    'swatch',
    'picker',
  ],
  icon: 'paintpalette',
  Screen: ColorConverterScreen,
};
