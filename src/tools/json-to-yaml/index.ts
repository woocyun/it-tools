import type { Tool } from '../types';
import { JsonToYamlScreen } from './screen';

export const jsonToYaml: Tool = {
  id: 'json-to-yaml',
  name: 'JSON to YAML',
  category: 'converter',
  summary: 'Convert JSON to YAML as you type',
  keywords: ['json', 'yaml', 'yml', 'convert', 'converter', 'export', 'config', 'kubernetes', 'serialize'],
  icon: 'list.dash',
  Screen: JsonToYamlScreen,
};
