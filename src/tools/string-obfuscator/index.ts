import type { Tool } from '../types';
import { StringObfuscatorScreen } from './screen';

export const stringObfuscator: Tool = {
  id: 'string-obfuscator',
  name: 'String obfuscator',
  category: 'text',
  summary: 'Hide most of a key, card number or email',
  keywords: ['obfuscate', 'mask', 'redact', 'hide', 'secret', 'censor', 'api key', 'token', 'card', 'email', 'phone'],
  icon: 'eye.slash',
  Screen: StringObfuscatorScreen,
};
