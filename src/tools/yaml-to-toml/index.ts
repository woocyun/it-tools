import type { Tool } from '../types';
import { YamlToTomlScreen } from './screen';

export const yamlToToml: Tool = {
  id: 'yaml-to-toml',
  name: 'YAML to TOML',
  category: 'converter',
  summary: 'Convert YAML to TOML as you type',
  keywords: ['yaml', 'yml', 'toml', 'convert', 'converter', 'config', 'configuration', 'cargo', 'pyproject', 'export'],
  icon: 'gearshape.arrow.triangle.2.circlepath',
  Screen: YamlToTomlScreen,
};
