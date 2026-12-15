import type { Tool } from '../types';
import { IntegerBaseConverterScreen } from './screen';

export const integerBaseConverter: Tool = {
  id: 'integer-base-converter',
  name: 'Integer base converter',
  category: 'converter',
  summary: 'Convert whole numbers between bases 2 to 36',
  keywords: ['binary', 'hex', 'hexadecimal', 'octal', 'decimal', 'radix', 'number', 'bigint', 'base36'],
  icon: 'textformat.123',
  Screen: IntegerBaseConverterScreen,
};
