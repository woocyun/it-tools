import type { Tool } from '../types';
import { TextToBinaryScreen } from './screen';

export const textToBinary: Tool = {
  id: 'text-to-binary',
  name: 'Text to binary',
  category: 'converter',
  summary: 'Write text as UTF-8 bytes in binary',
  keywords: ['binary', 'bits', 'bytes', 'ascii', 'utf-8', 'utf8', 'zeros and ones', 'base 2', 'hex', 'octal'],
  icon: 'switch.2',
  Screen: TextToBinaryScreen,
};
