import type { Tool } from '../types';
import { RandomPortGeneratorScreen } from './screen';

export const randomPortGenerator: Tool = {
  id: 'random-port-generator',
  name: 'Random port generator',
  category: 'development',
  summary: 'Random TCP and UDP ports for dev servers',
  keywords: ['port', 'tcp', 'udp', 'random', 'socket', 'server', 'localhost', 'dynamic', 'ephemeral', 'registered'],
  icon: 'die.face.5',
  Screen: RandomPortGeneratorScreen,
};
