import type { Tool } from '../types';
import { TextDiffScreen } from './screen';

export const textDiff: Tool = {
  id: 'text-diff',
  name: 'Text diff',
  category: 'text',
  summary: 'Compare two texts and see what changed',
  keywords: ['compare', 'comparison', 'difference', 'differences', 'changes', 'patch', 'unified', 'side by side', 'lines', 'words', 'git'],
  icon: 'arrow.left.arrow.right.square',
  Screen: TextDiffScreen,
};
