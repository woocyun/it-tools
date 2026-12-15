import { parseIpv4 } from '@/network/ipv4';

export type AddressKind = {
  /** A plain description of the kind of address, such as Private or Loopback. */
  kind: string;
  /** The block's name in the registry. */
  name: string;
  /** The block that contains the address, in CIDR notation. */
  block: string;
  /** Where the block is defined. */
  rfc: string;
  /** The registry's "Globally Reachable" column; `null` where it gives none. */
  globallyReachable: boolean | null;
  /** The IANA registry the entry comes from. */
  registry: string;
};

const SPECIAL_PURPOSE = 'IANA IPv4 Special-Purpose Address Registry';

type Entry = Omit<AddressKind, 'registry'>;

/**
 * The IANA IPv4 Special-Purpose Address Registry, as last updated on 2026-12-08:
 * https://www.iana.org/assignments/iana-ipv4-special-registry/
 *
 * Names are the registry's, without quotation marks. The registry also cites an Internet-Draft
 * (intarea-v4-via-v6) for 192.0.0.8/32; only the RFC is listed here. 192.0.0.170/32 and
 * 192.0.0.171/32 share one registry row.
 */
const REGISTRY: readonly Entry[] = [
  { block: '0.0.0.0/8', name: 'This network', kind: 'This network', rfc: 'RFC 791, section 3.2', globallyReachable: false },
  { block: '0.0.0.0/32', name: 'This host on this network', kind: 'This host', rfc: 'RFC 1122, section 3.2.1.3', globallyReachable: false },
  { block: '10.0.0.0/8', name: 'Private-Use', kind: 'Private', rfc: 'RFC 1918', globallyReachable: false },
  { block: '100.64.0.0/10', name: 'Shared Address Space', kind: 'Shared (carrier-grade NAT)', rfc: 'RFC 6598', globallyReachable: false },
  { block: '127.0.0.0/8', name: 'Loopback', kind: 'Loopback', rfc: 'RFC 1122, section 3.2.1.3', globallyReachable: false },
  { block: '169.254.0.0/16', name: 'Link Local', kind: 'Link-local', rfc: 'RFC 3927', globallyReachable: false },
  { block: '172.16.0.0/12', name: 'Private-Use', kind: 'Private', rfc: 'RFC 1918', globallyReachable: false },
  { block: '192.0.0.0/24', name: 'IETF Protocol Assignments', kind: 'Protocol assignment', rfc: 'RFC 6890, section 2.1', globallyReachable: false },
  { block: '192.0.0.0/29', name: 'IPv4 Service Continuity Prefix', kind: 'Protocol assignment', rfc: 'RFC 7335', globallyReachable: false },
  { block: '192.0.0.8/32', name: 'IPv4 dummy address', kind: 'Protocol assignment', rfc: 'RFC 7600', globallyReachable: false },
  { block: '192.0.0.9/32', name: 'Port Control Protocol Anycast', kind: 'Anycast', rfc: 'RFC 7723', globallyReachable: true },
  { block: '192.0.0.10/32', name: 'Traversal Using Relays around NAT Anycast', kind: 'Anycast', rfc: 'RFC 8155', globallyReachable: true },
  { block: '192.0.0.170/32', name: 'NAT64/DNS64 Discovery', kind: 'Protocol assignment', rfc: 'RFC 8880; RFC 7050, section 2.2', globallyReachable: false },
  { block: '192.0.0.171/32', name: 'NAT64/DNS64 Discovery', kind: 'Protocol assignment', rfc: 'RFC 8880; RFC 7050, section 2.2', globallyReachable: false },
  { block: '192.0.2.0/24', name: 'Documentation (TEST-NET-1)', kind: 'Documentation', rfc: 'RFC 5737', globallyReachable: false },
  { block: '192.31.196.0/24', name: 'AS112-v4', kind: 'Anycast', rfc: 'RFC 7535', globallyReachable: true },
  { block: '192.52.193.0/24', name: 'AMT', kind: 'Anycast', rfc: 'RFC 7450', globallyReachable: true },
  { block: '192.88.99.0/24', name: 'Deprecated (6to4 Relay Anycast)', kind: 'Deprecated', rfc: 'RFC 7526', globallyReachable: null },
  { block: '192.88.99.2/32', name: '6a44-relay anycast address', kind: 'Anycast', rfc: 'RFC 6751', globallyReachable: false },
  { block: '192.168.0.0/16', name: 'Private-Use', kind: 'Private', rfc: 'RFC 1918', globallyReachable: false },
  { block: '192.175.48.0/24', name: 'Direct Delegation AS112 Service', kind: 'Anycast', rfc: 'RFC 7534', globallyReachable: true },
  { block: '198.18.0.0/15', name: 'Benchmarking', kind: 'Benchmarking', rfc: 'RFC 2544', globallyReachable: false },
  { block: '198.51.100.0/24', name: 'Documentation (TEST-NET-2)', kind: 'Documentation', rfc: 'RFC 5737', globallyReachable: false },
  { block: '203.0.113.0/24', name: 'Documentation (TEST-NET-3)', kind: 'Documentation', rfc: 'RFC 5737', globallyReachable: false },
  { block: '240.0.0.0/4', name: 'Reserved', kind: 'Reserved', rfc: 'RFC 1112, section 4', globallyReachable: false },
  { block: '255.255.255.255/32', name: 'Limited Broadcast', kind: 'Broadcast', rfc: 'RFC 8190; RFC 919, section 7', globallyReachable: false },
];

/**
 * Multicast is not in the special-purpose registry. Its block comes from the IANA IPv4 Multicast
 * Address Space Registry, which defers to RFC 5771.
 */
const MULTICAST: Entry = {
  block: '224.0.0.0/4',
  name: 'Multicast',
  kind: 'Multicast',
  rfc: 'RFC 5771',
  globallyReachable: null,
};

type Range = { entry: Entry; registry: string; first: number; size: number };

function toRange(entry: Entry, registry: string): Range {
  const [address, prefix] = entry.block.split('/');
  const size = 2 ** (32 - Number(prefix));
  return { entry, registry, first: parseIpv4(address)!, size };
}

// Smallest block first, so an address gets the most specific entry: 192.0.0.9 is Port Control
// Protocol Anycast, not just an IETF Protocol Assignment.
const RANGES: readonly Range[] = [
  ...REGISTRY.map((entry) => toRange(entry, SPECIAL_PURPOSE)),
  toRange(MULTICAST, 'IANA IPv4 Multicast Address Space Registry'),
].sort((a, b) => a.size - b.size);

/**
 * The special-purpose block an address belongs to, or `null` for an ordinary public address.
 * Where blocks nest, the smallest wins.
 */
export function addressKind(value: number): AddressKind | null {
  const range = RANGES.find(({ first, size }) => value >= first && value < first + size);
  return range ? { ...range.entry, registry: range.registry } : null;
}
