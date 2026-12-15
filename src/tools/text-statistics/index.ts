import type { Tool } from '../types';
import { TextStatisticsScreen } from './screen';

export const textStatistics: Tool = {
  id: 'text-statistics',
  name: 'Text statistics',
  category: 'text',
  summary: 'Count characters, words, lines and bytes',
  keywords: ['count', 'counter', 'length', 'size', 'letters', 'characters', 'words', 'sentences', 'paragraphs', 'utf-8', 'utf8', 'wc'],
  icon: 'chart.bar.doc.horizontal',
  Screen: TextStatisticsScreen,
};
