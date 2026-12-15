import type { Tool } from '../types';
import { UrlEncoderScreen } from './screen';

export const urlEncoder: Tool = {
  id: 'url-encoder',
  name: 'URL encoder',
  category: 'web',
  summary: 'Percent-encode text for URLs and decode it back',
  keywords: ['url', 'uri', 'percent', 'encode', 'decode', 'escape', 'unescape', 'urlencode', 'urldecode', 'query', '%20'],
  icon: 'link',
  Screen: UrlEncoderScreen,
};
