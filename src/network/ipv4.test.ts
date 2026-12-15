import {
  blockSize,
  formatCidr,
  formatIpv4,
  IPV4_ADDRESSES,
  ipv4Octets,
  isPartialIpv4,
  maskForPrefix,
  networkAddress,
  parseIpv4,
  prefixForMask,
} from './ipv4';

describe('parseIpv4', () => {
  it('reads dotted decimal as an unsigned 32-bit number', () => {
    expect(parseIpv4('0.0.0.0')).toBe(0);
    expect(parseIpv4('192.0.2.10')).toBe(0xc000020a);
    expect(parseIpv4('255.255.255.255')).toBe(0xffffffff);
  });

  it.each(['', '192.0.2', '192.0.2.1.5', '192.0.2.256', '192.0.2.-1', '192.0.2.a', '192.0.02.1', '192.0.2.', '1e1.0.0.1', ' 192.0.2.1'])(
    'rejects %p',
    (text) => {
      expect(parseIpv4(text)).toBeNull();
    },
  );
});

describe('isPartialIpv4', () => {
  it.each(['1', '19', '192', '192.', '192.0', '192.0.', '192.0.2', '192.0.2.'])('accepts %p as unfinished', (text) => {
    expect(isPartialIpv4(text)).toBe(true);
  });

  it.each(['', '192.0.2.1', '192.0.2.10', '256', '192.0.300', '192..2', '.192', '192.0.2.1.', 'a', '01', '192.0.2.10/'])(
    'rejects %p',
    (text) => {
      expect(isPartialIpv4(text)).toBe(false);
    },
  );
});

describe('formatIpv4', () => {
  it('round-trips with parseIpv4, including addresses above 127.255.255.255', () => {
    for (const text of ['0.0.0.0', '127.0.0.1', '128.0.0.0', '203.0.113.255', '255.255.255.255']) {
      expect(formatIpv4(parseIpv4(text)!)).toBe(text);
    }
  });
});

describe('masks and blocks', () => {
  it('maps contiguous masks to their prefix length', () => {
    expect(prefixForMask(parseIpv4('0.0.0.0')!)).toBe(0);
    expect(prefixForMask(parseIpv4('255.255.255.192')!)).toBe(26);
    expect(prefixForMask(parseIpv4('255.255.255.255')!)).toBe(32);
  });

  it('rejects masks with a gap in the one bits', () => {
    expect(prefixForMask(parseIpv4('255.0.255.0')!)).toBeNull();
    expect(prefixForMask(parseIpv4('0.0.0.255')!)).toBeNull();
  });

  it('gives the mask, size and network of a prefix', () => {
    expect(formatIpv4(maskForPrefix(22))).toBe('255.255.252.0');
    expect(blockSize(0)).toBe(2 ** 32);
    expect(blockSize(32)).toBe(1);
    expect(formatCidr(networkAddress(parseIpv4('203.0.113.77')!, 22), 22)).toBe('203.0.112.0/22');
    expect(formatCidr(networkAddress(parseIpv4('255.255.255.255')!, 1), 1)).toBe('128.0.0.0/1');
  });
});

describe('ipv4Octets', () => {
  it('splits an address into its octets, most significant first', () => {
    expect(ipv4Octets(0xc0000201)).toEqual([192, 0, 2, 1]);
    expect(ipv4Octets(IPV4_ADDRESSES - 1)).toEqual([255, 255, 255, 255]);
  });
});
