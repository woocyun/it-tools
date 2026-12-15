import type { Tool } from '../types';
import { Base64FileConverterScreen } from './screen';

export const base64FileConverter: Tool = {
  id: 'base64-file-converter',
  name: 'Base64 file converter',
  category: 'converter',
  summary: 'Turn files into Base64 and back',
  keywords: ['base64', 'file', 'data uri', 'data url', 'encode', 'decode', 'image', 'mime', 'attachment', 'url-safe'],
  icon: 'doc.badge.arrow.up',
  Screen: Base64FileConverterScreen,
};
