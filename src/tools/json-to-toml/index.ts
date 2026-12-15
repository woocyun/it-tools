import type { Tool } from '../types';
import { JsonToTomlScreen } from './screen';

export const jsonToToml: Tool = {
  id: 'json-to-toml',
  name: 'JSON to TOML',
  category: 'converter',
  summary: 'Convert JSON to TOML as you type',
  keywords: ['json', 'toml', 'convert', 'converter', 'config', 'configuration', 'cargo', 'pyproject', 'export'],
  icon: 'slider.horizontal.3',
  Screen: JsonToTomlScreen,
};
