import type { Tool } from '../types';
import { BcryptScreen } from './screen';

export const bcrypt: Tool = {
  id: 'bcrypt',
  name: 'Bcrypt',
  category: 'crypto',
  summary: 'Hash and check passwords with bcrypt',
  keywords: ['bcrypt', 'hash', 'password', 'salt', 'cost', 'rounds', 'blowfish', 'verify', 'compare', '2a', '2b', '2y'],
  icon: 'lock.square.stack',
  Screen: BcryptScreen,
};
