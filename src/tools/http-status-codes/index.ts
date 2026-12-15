import type { Tool } from '../types';
import { HttpStatusCodesScreen } from './screen';

export const httpStatusCodes: Tool = {
  id: 'http-status-codes',
  name: 'HTTP status codes',
  category: 'web',
  summary: 'Look up what an HTTP status code means',
  keywords: ['http', 'status', 'code', 'response', 'error', 'redirect', '404', '500', 'rfc 9110', 'iana', 'reason phrase'],
  icon: 'list.number',
  Screen: HttpStatusCodesScreen,
};
