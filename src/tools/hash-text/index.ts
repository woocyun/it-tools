import type { Tool } from '../types';
import { HashTextScreen } from './screen';

export const hashText: Tool = {
  id: 'hash-text',
  name: 'Hash text',
  category: 'crypto',
  summary: 'MD5 and SHA digests of text',
  keywords: ['md5', 'sha', 'sha1', 'sha256', 'sha384', 'sha512', 'digest', 'checksum', 'hex', 'base64'],
  icon: 'checkmark.seal',
  Screen: HashTextScreen,
};
