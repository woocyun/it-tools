import type { Tool } from '../types';
import { TextEncryptionScreen } from './screen';

export const textEncryption: Tool = {
  id: 'text-encryption',
  name: 'Text encryption',
  category: 'crypto',
  summary: 'Encrypt and decrypt text with a passphrase',
  keywords: [
    'aes',
    'aes-256',
    'gcm',
    'cbc',
    'encrypt',
    'encryption',
    'decrypt',
    'decryption',
    'cipher',
    'passphrase',
    'password',
    'pbkdf2',
    'openssl',
    'secret',
  ],
  icon: 'lock.square',
  Screen: TextEncryptionScreen,
};
