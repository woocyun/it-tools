import type { Tool } from '../types';
import { PhoneParserAndFormatterScreen } from './screen';

export const phoneParserAndFormatter: Tool = {
  id: 'phone-parser-and-formatter',
  name: 'Phone parser and formatter',
  category: 'data',
  summary: 'Check, parse and format phone numbers',
  keywords: [
    'phone',
    'telephone',
    'number',
    'e164',
    'e.164',
    'mobile',
    'cell',
    'format',
    'validate',
    'parse',
    'international',
    'country code',
    'calling code',
    'rfc 3966',
    'tel',
    'libphonenumber',
  ],
  icon: 'phone',
  Screen: PhoneParserAndFormatterScreen,
};
