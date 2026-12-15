import type { Tool } from '../types';
import { XmlToJsonScreen } from './screen';

export const xmlToJson: Tool = {
  id: 'xml-to-json',
  name: 'XML to JSON',
  category: 'converter',
  summary: 'Convert XML to JSON as you type',
  keywords: ['xml', 'json', 'convert', 'converter', 'import', 'markup', 'attributes', 'elements', 'parse', 'cdata'],
  icon: 'arrow.triangle.2.circlepath.doc.on.clipboard',
  Screen: XmlToJsonScreen,
};
