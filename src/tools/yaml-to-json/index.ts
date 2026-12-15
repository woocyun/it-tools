import type { Tool } from '../types';
import { YamlToJsonScreen } from './screen';

export const yamlToJson: Tool = {
  id: 'yaml-to-json',
  name: 'YAML to JSON',
  category: 'converter',
  summary: 'Convert YAML to JSON as you type',
  keywords: ['yaml', 'yml', 'json', 'convert', 'converter', 'anchors', 'aliases', 'merge keys', 'config'],
  icon: 'arrow.right.doc.on.clipboard',
  Screen: YamlToJsonScreen,
};
