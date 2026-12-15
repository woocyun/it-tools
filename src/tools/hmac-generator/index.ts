import type { Tool } from '../types';
import { HmacGeneratorScreen } from './screen';

export const hmacGenerator: Tool = {
  id: 'hmac-generator',
  name: 'HMAC generator',
  category: 'crypto',
  summary: 'Keyed hash of a message and a secret key',
  keywords: ['mac', 'signature', 'sign', 'secret', 'key', 'md5', 'sha', 'sha1', 'sha256', 'sha384', 'sha512', 'webhook', 'hex', 'base64'],
  icon: 'signature',
  Screen: HmacGeneratorScreen,
};
