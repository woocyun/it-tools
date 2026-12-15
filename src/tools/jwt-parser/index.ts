import type { Tool } from '../types';
import { JwtParserScreen } from './screen';

export const jwtParser: Tool = {
  id: 'jwt-parser',
  name: 'JWT parser',
  category: 'web',
  summary: 'Decode the header and claims of a JWT',
  keywords: ['jwt', 'json web token', 'token', 'decode', 'decoder', 'parse', 'claims', 'header', 'payload', 'bearer', 'jws', 'jwe', 'exp', 'expiry', 'oauth', 'openid', 'id token', 'access token'],
  icon: 'key.viewfinder',
  Screen: JwtParserScreen,
};
