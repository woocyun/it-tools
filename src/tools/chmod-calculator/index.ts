import type { Tool } from '../types';
import { ChmodCalculatorScreen } from './screen';

export const chmodCalculator: Tool = {
  id: 'chmod-calculator',
  name: 'Chmod calculator',
  category: 'development',
  summary: 'Work out Unix file permissions both ways',
  keywords: ['permissions', 'octal', 'unix', 'linux', 'file', 'mode', 'setuid', 'setgid', 'sticky', 'ls'],
  icon: 'lock.doc',
  Screen: ChmodCalculatorScreen,
};
