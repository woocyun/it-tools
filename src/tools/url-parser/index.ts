import type { Tool } from '../types';
import { UrlParserScreen } from './screen';

export const urlParser: Tool = {
  id: 'url-parser',
  name: 'URL parser',
  category: 'web',
  summary: 'Split a URL into its parts and parameters',
  keywords: [
    'url',
    'uri',
    'parse',
    'split',
    'scheme',
    'protocol',
    'host',
    'hostname',
    'port',
    'path',
    'query',
    'parameters',
    'params',
    'fragment',
    'origin',
    'punycode',
    'idn',
  ],
  icon: 'rectangle.and.text.magnifyingglass',
  Screen: UrlParserScreen,
};
