import type { Tool } from '../types';
import { EtaCalculatorScreen } from './screen';

export const etaCalculator: Tool = {
  id: 'eta-calculator',
  name: 'ETA calculator',
  category: 'math',
  summary: 'Estimate when a job will finish',
  keywords: [
    'eta',
    'time remaining',
    'progress',
    'estimate',
    'download',
    'upload',
    'copy',
    'transfer',
    'finish',
    'rate',
    'speed',
    'bytes',
  ],
  icon: 'hourglass',
  Screen: EtaCalculatorScreen,
};
