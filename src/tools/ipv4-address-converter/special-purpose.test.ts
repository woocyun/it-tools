import { parseIpv4 } from '@/network/ipv4';

import { addressKind } from './special-purpose';

function kindOf(address: string) {
  return addressKind(parseIpv4(address)!);
}

describe('addressKind', () => {
  it.each([
    ['10.1.2.3', 'Private', '10.0.0.0/8', 'RFC 1918'],
    ['172.31.255.255', 'Private', '172.16.0.0/12', 'RFC 1918'],
    ['192.168.0.1', 'Private', '192.168.0.0/16', 'RFC 1918'],
    ['127.0.0.1', 'Loopback', '127.0.0.0/8', 'RFC 1122, section 3.2.1.3'],
    ['169.254.10.20', 'Link-local', '169.254.0.0/16', 'RFC 3927'],
    ['100.64.0.1', 'Shared (carrier-grade NAT)', '100.64.0.0/10', 'RFC 6598'],
    ['100.127.255.255', 'Shared (carrier-grade NAT)', '100.64.0.0/10', 'RFC 6598'],
    ['192.0.2.1', 'Documentation', '192.0.2.0/24', 'RFC 5737'],
    ['198.51.100.7', 'Documentation', '198.51.100.0/24', 'RFC 5737'],
    ['203.0.113.255', 'Documentation', '203.0.113.0/24', 'RFC 5737'],
    ['198.19.0.1', 'Benchmarking', '198.18.0.0/15', 'RFC 2544'],
    ['224.0.0.1', 'Multicast', '224.0.0.0/4', 'RFC 5771'],
    ['239.255.255.255', 'Multicast', '224.0.0.0/4', 'RFC 5771'],
    ['240.0.0.1', 'Reserved', '240.0.0.0/4', 'RFC 1112, section 4'],
    ['255.255.255.254', 'Reserved', '240.0.0.0/4', 'RFC 1112, section 4'],
    ['255.255.255.255', 'Broadcast', '255.255.255.255/32', 'RFC 8190; RFC 919, section 7'],
    ['0.0.0.0', 'This host', '0.0.0.0/32', 'RFC 1122, section 3.2.1.3'],
    ['0.1.2.3', 'This network', '0.0.0.0/8', 'RFC 791, section 3.2'],
  ])('describes %s as %s (%s, %s)', (address, kind, block, rfc) => {
    expect(kindOf(address)).toMatchObject({ kind, block, rfc });
  });

  it('picks the smallest block that holds the address', () => {
    expect(kindOf('192.0.0.9')).toMatchObject({ name: 'Port Control Protocol Anycast', globallyReachable: true });
    expect(kindOf('192.0.0.7')).toMatchObject({ name: 'IPv4 Service Continuity Prefix', block: '192.0.0.0/29' });
    expect(kindOf('192.0.0.200')).toMatchObject({ name: 'IETF Protocol Assignments', block: '192.0.0.0/24' });
    expect(kindOf('192.0.0.171')).toMatchObject({ name: 'NAT64/DNS64 Discovery', block: '192.0.0.171/32' });
    expect(kindOf('192.88.99.2')).toMatchObject({ name: '6a44-relay anycast address' });
    expect(kindOf('192.88.99.1')).toMatchObject({ kind: 'Deprecated', globallyReachable: null });
  });

  it('names the registry each entry comes from', () => {
    expect(kindOf('10.0.0.1')?.registry).toBe('IANA IPv4 Special-Purpose Address Registry');
    expect(kindOf('224.0.0.1')?.registry).toBe('IANA IPv4 Multicast Address Space Registry');
  });

  it('returns null for ordinary public addresses, including next to special blocks', () => {
    for (const address of ['1.1.1.1', '9.255.255.255', '11.0.0.0', '100.63.255.255', '100.128.0.0', '172.32.0.0', '192.0.3.0', '223.255.255.255']) {
      expect([address, kindOf(address)]).toEqual([address, null]);
    }
  });
});
