import type { Tool } from '../types';
import { TomlToYamlScreen } from './screen';

export const tomlToYaml: Tool = {
  id: 'toml-to-yaml',
  name: 'TOML to YAML',
  category: 'converter',
  summary: 'Convert TOML to YAML as you type',
  keywords: ['toml', 'yaml', 'yml', 'convert', 'converter', 'config', 'configuration', 'cargo', 'pyproject'],
  icon: 'list.dash.header.rectangle',
  Screen: TomlToYamlScreen,
};
