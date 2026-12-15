import type { Tool } from '../types';
import { UserAgentParserScreen } from './screen';

export const userAgentParser: Tool = {
  id: 'user-agent-parser',
  name: 'User agent parser',
  category: 'web',
  summary: 'Read the browser, system and device in a UA',
  keywords: [
    'user agent',
    'user-agent',
    'useragent',
    'ua',
    'browser',
    'engine',
    'device',
    'os',
    'operating system',
    'bot',
    'crawler',
    'header',
    'client hints',
  ],
  icon: 'macbook.and.iphone',
  Screen: UserAgentParserScreen,
};
