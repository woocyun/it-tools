import type { Tool } from '../types';
import { RandomNumberGeneratorScreen } from './screen';

export const randomNumberGenerator: Tool = {
  id: 'random-number-generator',
  name: 'Random number generator',
  category: 'math',
  summary: 'Random whole or decimal numbers in a range',
  keywords: ['random', 'number', 'integer', 'decimal', 'range', 'lottery', 'pick', 'draw', 'raffle', 'rng'],
  icon: 'number.square',
  Screen: RandomNumberGeneratorScreen,
};
