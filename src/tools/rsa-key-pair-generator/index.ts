import type { Tool } from '../types';
import { RsaKeyPairGeneratorScreen } from './screen';

export const rsaKeyPairGenerator: Tool = {
  id: 'rsa-key-pair-generator',
  name: 'RSA key pair generator',
  category: 'crypto',
  summary: 'RSA keys as PEM and OpenSSH, made offline',
  keywords: ['rsa', 'key', 'pair', 'keypair', 'pem', 'pkcs8', 'spki', 'ssh', 'ssh-rsa', 'openssh', 'openssl', 'public', 'private', 'fingerprint', 'keygen'],
  icon: 'key.horizontal',
  Screen: RsaKeyPairGeneratorScreen,
};
