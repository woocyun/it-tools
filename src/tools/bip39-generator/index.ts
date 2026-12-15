import type { Tool } from '../types';
import { Bip39GeneratorScreen } from './screen';

export const bip39Generator: Tool = {
  id: 'bip39-generator',
  name: 'BIP39 generator',
  category: 'crypto',
  summary: 'Generate and check BIP39 mnemonic phrases',
  keywords: [
    'bip39',
    'bip-39',
    'mnemonic',
    'seed',
    'seed phrase',
    'recovery phrase',
    'wallet',
    'bitcoin',
    'crypto',
    'entropy',
    'passphrase',
    'words',
  ],
  icon: 'list.bullet.rectangle.portrait',
  Screen: Bip39GeneratorScreen,
};
