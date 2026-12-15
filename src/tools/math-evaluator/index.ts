import type { Tool } from '../types';
import { MathEvaluatorScreen } from './screen';

export const mathEvaluator: Tool = {
  id: 'math-evaluator',
  name: 'Math evaluator',
  category: 'math',
  summary: 'Evaluate math expressions as you type',
  keywords: [
    'math',
    'calculator',
    'expression',
    'evaluate',
    'formula',
    'arithmetic',
    'sqrt',
    'log',
    'sin',
    'cos',
    'tan',
    'trigonometry',
    'factorial',
    'pi',
    'variables',
  ],
  icon: 'function',
  Screen: MathEvaluatorScreen,
};
