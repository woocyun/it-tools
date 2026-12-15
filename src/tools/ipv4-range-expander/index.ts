import type { Tool } from '../types';
import { Ipv4RangeExpanderScreen } from './screen';

export const ipv4RangeExpander: Tool = {
  id: 'ipv4-range-expander',
  name: 'IPv4 range expander',
  category: 'network',
  summary: 'CIDR blocks that cover an address range',
  keywords: ['cidr', 'range', 'subnet', 'block', 'ip', 'address', 'prefix', 'aggregate', 'summarize'],
  icon: 'arrow.left.and.right.square',
  Screen: Ipv4RangeExpanderScreen,
};
