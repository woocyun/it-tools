import type { Tool } from '../types';
import { AsciiArtTextScreen } from './screen';

export const asciiArtText: Tool = {
  id: 'ascii-art-text',
  name: 'ASCII art text',
  category: 'text',
  summary: 'Big banner letters made of characters',
  keywords: ['ascii art', 'figlet', 'banner', 'big text', 'font', 'text art', 'large letters', 'flf', 'figfont'],
  icon: 'textformat.size.larger',
  Screen: AsciiArtTextScreen,
};
