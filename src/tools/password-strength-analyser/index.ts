import type { Tool } from '../types';
import { PasswordStrengthAnalyserScreen } from './screen';

export const passwordStrengthAnalyser: Tool = {
  id: 'password-strength-analyser',
  name: 'Password strength analyzer',
  category: 'crypto',
  summary: 'How long a password would take to guess',
  keywords: ['password', 'passphrase', 'strength', 'entropy', 'crack', 'guess', 'brute force', 'weak', 'strong', 'analyzer', 'analyser', 'checker', 'meter', 'security'],
  icon: 'lock.shield',
  Screen: PasswordStrengthAnalyserScreen,
};
