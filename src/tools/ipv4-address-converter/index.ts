import type { Tool } from '../types';
import { Ipv4AddressConverterScreen } from './screen';

export const ipv4AddressConverter: Tool = {
  id: 'ipv4-address-converter',
  name: 'IPv4 address converter',
  category: 'network',
  summary: 'An IPv4 address in decimal, hex and binary',
  keywords: ['ip', 'address', 'decimal', 'integer', 'hex', 'hexadecimal', 'binary', 'ipv6', 'mapped', 'private', 'rfc', 'iana'],
  icon: 'arrow.left.arrow.right.circle',
  Screen: Ipv4AddressConverterScreen,
};
