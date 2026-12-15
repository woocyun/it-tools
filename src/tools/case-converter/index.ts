import type { Tool } from '../types';
import { CaseConverterScreen } from './screen';

export const caseConverter: Tool = {
  id: 'case-converter',
  name: 'Case converter',
  category: 'converter',
  summary: 'Write text in camelCase, snake_case and more',
  keywords: [
    'case',
    'camel',
    'camelcase',
    'pascal',
    'snake',
    'constant',
    'kebab',
    'cobol',
    'train',
    'dot',
    'path',
    'sentence',
    'title',
    'lowercase',
    'uppercase',
    'capitalize',
    'alternating',
    'inverted',
    'identifier',
    'variable',
  ],
  icon: 'textformat.alt',
  Screen: CaseConverterScreen,
};
