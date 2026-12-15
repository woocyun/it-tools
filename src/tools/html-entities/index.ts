import type { Tool } from '../types';
import { HtmlEntitiesScreen } from './screen';

export const htmlEntities: Tool = {
  id: 'html-entities',
  name: 'HTML entities',
  category: 'web',
  summary: 'Escape text for HTML and unescape entities',
  keywords: [
    'html',
    'entity',
    'entities',
    'escape',
    'unescape',
    'encode',
    'decode',
    'character reference',
    'ampersand',
    '&amp;',
    'xml',
  ],
  icon: 'chevron.left.forwardslash.chevron.right',
  Screen: HtmlEntitiesScreen,
};
