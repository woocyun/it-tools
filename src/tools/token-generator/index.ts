import type { Tool } from '../types';
import { TokenGeneratorScreen } from './screen';

export const tokenGenerator: Tool = {
  id: 'token-generator',
  name: 'Token generator',
  category: 'crypto',
  summary: 'Random strings from the characters you choose',
  keywords: ['password', 'secret', 'random', 'string', 'api key', 'passphrase', 'entropy'],
  icon: 'dice',
  Screen: TokenGeneratorScreen,
};
