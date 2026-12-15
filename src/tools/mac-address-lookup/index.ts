import type { Tool } from '../types';
import { MacAddressLookupScreen } from './screen';

export const macAddressLookup: Tool = {
  id: 'mac-address-lookup',
  name: 'MAC address lookup',
  category: 'network',
  summary: 'Find the vendor of a MAC address',
  keywords: ['mac', 'oui', 'vendor', 'manufacturer', 'maker', 'ieee', 'ethernet', 'eui-48', 'hardware address', 'ma-l', 'ma-m', 'ma-s'],
  icon: 'building.2.crop.circle',
  Screen: MacAddressLookupScreen,
};
