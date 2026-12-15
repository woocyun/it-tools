import type { Tool } from '../types';
import { Ipv4SubnetCalculatorScreen } from './screen';

export const ipv4SubnetCalculator: Tool = {
  id: 'ipv4-subnet-calculator',
  name: 'IPv4 subnet calculator',
  category: 'network',
  summary: 'Network, netmask and host range for a CIDR block',
  keywords: ['cidr', 'ip', 'netmask', 'mask', 'broadcast', 'wildcard', 'hosts', 'prefix'],
  icon: 'point.3.connected.trianglepath.dotted',
  Screen: Ipv4SubnetCalculatorScreen,
};
