import type { Tool } from '../types';
import { JsonToXmlScreen } from './screen';

export const jsonToXml: Tool = {
  id: 'json-to-xml',
  name: 'JSON to XML',
  category: 'converter',
  summary: 'Convert JSON to XML as you type',
  keywords: ['json', 'xml', 'convert', 'converter', 'export', 'markup', 'attributes', 'elements', 'serialize'],
  icon: 'ellipsis.curlybraces',
  Screen: JsonToXmlScreen,
};
