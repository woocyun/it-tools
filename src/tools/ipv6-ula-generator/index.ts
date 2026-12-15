import type { Tool } from '../types';
import { Ipv6UlaGeneratorScreen } from './screen';

export const ipv6UlaGenerator: Tool = {
  id: 'ipv6-ula-generator',
  name: 'IPv6 ULA generator',
  category: 'network',
  summary: 'Random private IPv6 prefixes (RFC 4193)',
  keywords: ['ipv6', 'ula', 'unique', 'local', 'private', 'prefix', 'subnet', 'fd00', 'rfc 4193', 'global id'],
  icon: 'network.badge.shield.half.filled',
  Screen: Ipv6UlaGeneratorScreen,
};
