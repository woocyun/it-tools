import type { Tool } from '../types';
import { MacAddressGeneratorScreen } from './screen';

export const macAddressGenerator: Tool = {
  id: 'mac-address-generator',
  name: 'MAC address generator',
  category: 'network',
  summary: 'Random MAC addresses, local or with a prefix',
  keywords: ['mac', 'random', 'ethernet', 'eui-48', 'hardware address', 'oui', 'locally administered', 'virtual machine', 'vm'],
  icon: 'cable.connector',
  Screen: MacAddressGeneratorScreen,
};
