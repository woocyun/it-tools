import type { Tool } from '../types';
import { RegexTesterScreen } from './screen';

export const regexTester: Tool = {
  id: 'regex-tester',
  name: 'Regex tester',
  category: 'development',
  summary: 'Test a regular expression on text',
  keywords: ['regex', 'regexp', 'regular expression', 'pattern', 'match', 'test', 'replace', 'capture', 'group', 'javascript'],
  icon: 'text.magnifyingglass',
  Screen: RegexTesterScreen,
};
