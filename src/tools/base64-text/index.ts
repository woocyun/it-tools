import type { Tool } from '../types';
import { Base64TextScreen } from './screen';

export const base64Text: Tool = {
  id: 'base64-text',
  name: 'Base64 text',
  category: 'converter',
  summary: 'Encode and decode text as Base64',
  keywords: ['base64', 'base64url', 'encode', 'decode', 'utf-8', 'url-safe', 'jwt'],
  icon: 'arrow.left.arrow.right.square',
  Screen: Base64TextScreen,
};
