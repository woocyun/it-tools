import type { Tool } from '../types';
import { TomlToJsonScreen } from './screen';

export const tomlToJson: Tool = {
  id: 'toml-to-json',
  name: 'TOML to JSON',
  category: 'converter',
  summary: 'Convert TOML to JSON as you type',
  keywords: ['toml', 'json', 'convert', 'converter', 'config', 'configuration', 'cargo', 'pyproject', 'import'],
  icon: 'gearshape.2',
  Screen: TomlToJsonScreen,
};
