import type { Tool } from '../types';
import { UlidGeneratorScreen } from './screen';

export const ulidGenerator: Tool = {
  id: 'ulid-generator',
  name: 'ULID generator',
  category: 'crypto',
  summary: 'Sortable identifiers that begin with the time',
  keywords: ['identifier', 'unique', 'random', 'sortable', 'lexicographic', 'timestamp', 'base32', 'crockford'],
  icon: 'arrow.up.arrow.down.square',
  Screen: UlidGeneratorScreen,
};
