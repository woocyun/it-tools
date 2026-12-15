import type { Tool } from '../types';
import { DockerRunToComposeScreen } from './screen';

export const dockerRunToCompose: Tool = {
  id: 'docker-run-to-compose',
  name: 'Docker run to Compose',
  category: 'development',
  summary: 'Turn docker run commands into Compose YAML',
  keywords: [
    'docker',
    'docker run',
    'compose',
    'docker compose',
    'docker-compose',
    'compose.yaml',
    'container',
    'service',
    'yaml',
    'yml',
    'convert',
    'converter',
  ],
  icon: 'shippingbox',
  Screen: DockerRunToComposeScreen,
};
