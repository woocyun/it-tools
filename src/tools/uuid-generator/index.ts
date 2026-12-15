import type { Tool } from '../types';
import { UuidGeneratorScreen } from './screen';

export const uuidGenerator: Tool = {
  id: 'uuid-generator',
  name: 'UUID generator',
  category: 'crypto',
  summary: 'Random and time-ordered UUIDs',
  keywords: ['guid', 'identifier', 'unique', 'v4', 'v7', 'random'],
  icon: 'number',
  Screen: UuidGeneratorScreen,
};
