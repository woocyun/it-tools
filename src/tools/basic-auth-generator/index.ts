import type { Tool } from '../types';
import { BasicAuthGeneratorScreen } from './screen';

export const basicAuthGenerator: Tool = {
  id: 'basic-auth-generator',
  name: 'Basic auth generator',
  category: 'web',
  summary: 'Build and read HTTP Basic auth headers',
  keywords: [
    'basic',
    'auth',
    'authentication',
    'authorization',
    'header',
    'credentials',
    'username',
    'password',
    'http',
    'base64',
    'curl',
    'rfc 7617',
    'decode',
    'encode',
  ],
  icon: 'person.badge.key',
  Screen: BasicAuthGeneratorScreen,
};
