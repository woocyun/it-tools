import type { Tool } from '../types';
import { PercentageCalculatorScreen } from './screen';

export const percentageCalculator: Tool = {
  id: 'percentage-calculator',
  name: 'Percentage calculator',
  category: 'math',
  summary: 'Work out percentages and percentage change',
  keywords: ['percent', '%', 'ratio', 'proportion', 'increase', 'decrease', 'difference', 'growth', 'discount', 'tip'],
  icon: 'percent',
  Screen: PercentageCalculatorScreen,
};
