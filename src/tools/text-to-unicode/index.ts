import type { Tool } from '../types';
import { TextToUnicodeScreen } from './screen';

export const textToUnicode: Tool = {
  id: 'text-to-unicode',
  name: 'Text to Unicode',
  category: 'converter',
  summary: 'Show text as code points and escapes',
  keywords: [
    'unicode',
    'code point',
    'codepoint',
    'escape',
    'unescape',
    'utf-16',
    'utf-8',
    'surrogate',
    'emoji',
    'character',
    'html entity',
    'css',
    'javascript',
    'python',
  ],
  icon: 'character.textbox',
  Screen: TextToUnicodeScreen,
};
