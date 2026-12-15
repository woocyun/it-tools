import type { Tool } from '../types';
import { RegexCheatsheetScreen } from './screen';

export const regexCheatsheet: Tool = {
  id: 'regex-cheatsheet',
  name: 'Regex cheatsheet',
  category: 'development',
  summary: 'JavaScript regex syntax, searchable',
  keywords: [
    'regex',
    'regexp',
    'regular expression',
    'cheatsheet',
    'reference',
    'memo',
    'pattern',
    'lookahead',
    'lookbehind',
    'quantifier',
    'flags',
  ],
  icon: 'asterisk.circle',
  Screen: RegexCheatsheetScreen,
};
