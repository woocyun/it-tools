import type { Tool } from '../types';
import { JsonDiffScreen } from './screen';

export const jsonDiff: Tool = {
  id: 'json-diff',
  name: 'JSON diff',
  category: 'web',
  summary: 'Compare two JSON documents as data',
  keywords: ['json', 'diff', 'compare', 'comparison', 'difference', 'differences', 'changes', 'patch', 'json patch', 'rfc 6902', 'deep equal', 'objects', 'arrays'],
  icon: 'curlybraces.square',
  Screen: JsonDiffScreen,
};
