import type { Tool } from '../types';
import { SvgPlaceholderGeneratorScreen } from './screen';

export const svgPlaceholderGenerator: Tool = {
  id: 'svg-placeholder-generator',
  name: 'SVG placeholder generator',
  category: 'images',
  summary: 'Placeholder images as SVG and data URIs',
  keywords: ['svg', 'placeholder', 'image', 'dummy', 'mockup', 'wireframe', 'data uri', 'img', 'size', 'blank'],
  icon: 'photo',
  Screen: SvgPlaceholderGeneratorScreen,
};
