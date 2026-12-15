import type { Tool } from '../types';
import { YamlViewerScreen } from './screen';

export const yamlViewer: Tool = {
  id: 'yaml-viewer',
  name: 'YAML viewer',
  category: 'development',
  summary: 'Check, reformat and explore YAML',
  keywords: ['yaml', 'yml', 'format', 'prettify', 'pretty print', 'beautify', 'indent', 'validate', 'validator', 'lint', 'tree', 'anchors', 'aliases'],
  icon: 'list.bullet.indent',
  Screen: YamlViewerScreen,
};
