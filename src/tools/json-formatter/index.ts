import type { Tool } from '../types';
import { JsonFormatterScreen } from './screen';

export const jsonFormatter: Tool = {
  id: 'json-formatter',
  name: 'JSON formatter',
  category: 'development',
  summary: 'Pretty-print, minify and check JSON',
  keywords: ['json', 'format', 'prettify', 'pretty print', 'beautify', 'minify', 'compact', 'indent', 'sort keys', 'validate', 'validator', 'lint'],
  icon: 'curlybraces',
  Screen: JsonFormatterScreen,
};
