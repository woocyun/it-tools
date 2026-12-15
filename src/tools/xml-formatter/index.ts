import type { Tool } from '../types';
import { XmlFormatterScreen } from './screen';

export const xmlFormatter: Tool = {
  id: 'xml-formatter',
  name: 'XML formatter',
  category: 'development',
  summary: 'Pretty-print, minify and check XML',
  keywords: [
    'xml',
    'format',
    'prettify',
    'pretty print',
    'beautify',
    'minify',
    'compact',
    'indent',
    'validate',
    'validator',
    'well-formed',
    'lint',
    'markup',
  ],
  icon: 'chevron.left.slash.chevron.right',
  Screen: XmlFormatterScreen,
};
