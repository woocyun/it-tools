import { calculateSubnet, formatIpv4, parseIpv4, prefixForMask, type Subnet } from './subnet';

function subnetOf(input: string): Subnet {
  const result = calculateSubnet(input);
  if (!result.ok) throw new Error(`Expected a subnet for "${input}", got: ${result.error}`);
  return result.subnet;
}

function errorOf(input: string): string {
  const result = calculateSubnet(input);
  if (result.ok) throw new Error(`Expected an error for "${input}"`);
  return result.error;
}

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

describe('formatIpv4', () => {
  it('round-trips with parseIpv4, including addresses above 127.255.255.255', () => {
    for (const text of ['0.0.0.0', '127.0.0.1', '128.0.0.0', '203.0.113.255', '255.255.255.255']) {
      expect(formatIpv4(parseIpv4(text)!)).toBe(text);
    }
  });
});

describe('prefixForMask', () => {
  it('maps contiguous masks to their prefix length', () => {
    expect(prefixForMask(parseIpv4('0.0.0.0')!)).toBe(0);
    expect(prefixForMask(parseIpv4('255.255.255.192')!)).toBe(26);
    expect(prefixForMask(parseIpv4('255.255.255.255')!)).toBe(32);
  });

  it('rejects masks with a gap in the one bits', () => {
    expect(prefixForMask(parseIpv4('255.0.255.0')!)).toBeNull();
    expect(prefixForMask(parseIpv4('0.0.0.255')!)).toBeNull();
  });
});

describe('calculateSubnet', () => {
  it('describes an ordinary subnet', () => {
    expect(subnetOf('192.0.2.10/26')).toEqual({
      address: '192.0.2.10',
      prefix: 26,
      cidr: '192.0.2.0/26',
      network: '192.0.2.0',
      netmask: '255.255.255.192',
      wildcard: '0.0.0.63',
      broadcast: '192.0.2.63',
      firstHost: '192.0.2.1',
      lastHost: '192.0.2.62',
      usableHosts: 62,
      totalAddresses: 64,
    });
  });

  it('finds the subnet for an address in the middle of a block', () => {
    const subnet = subnetOf('198.51.100.200/27');
    expect(subnet.network).toBe('198.51.100.192');
    expect(subnet.broadcast).toBe('198.51.100.223');
    expect(subnet.firstHost).toBe('198.51.100.193');
    expect(subnet.lastHost).toBe('198.51.100.222');
  });

  it('handles prefixes that cross octet boundaries', () => {
    const subnet = subnetOf('203.0.113.77/22');
    expect(subnet.network).toBe('203.0.112.0');
    expect(subnet.netmask).toBe('255.255.252.0');
    expect(subnet.broadcast).toBe('203.0.115.255');
    expect(subnet.usableHosts).toBe(1022);
  });

  it('handles addresses in the upper half of the address space', () => {
    const subnet = subnetOf('255.255.255.255/1');
    expect(subnet.network).toBe('128.0.0.0');
    expect(subnet.netmask).toBe('128.0.0.0');
    expect(subnet.broadcast).toBe('255.255.255.255');
    expect(subnet.totalAddresses).toBe(2 ** 31);
  });

  it('covers the whole address space for /0', () => {
    const subnet = subnetOf('192.0.2.10/0');
    expect(subnet.network).toBe('0.0.0.0');
    expect(subnet.netmask).toBe('0.0.0.0');
    expect(subnet.wildcard).toBe('255.255.255.255');
    expect(subnet.broadcast).toBe('255.255.255.255');
    expect(subnet.totalAddresses).toBe(2 ** 32);
    expect(subnet.usableHosts).toBe(2 ** 32 - 2);
  });

  it('treats /31 as a point-to-point link with two usable addresses', () => {
    const subnet = subnetOf('192.0.2.5/31');
    expect(subnet.network).toBe('192.0.2.4');
    expect(subnet.firstHost).toBe('192.0.2.4');
    expect(subnet.lastHost).toBe('192.0.2.5');
    expect(subnet.usableHosts).toBe(2);
    expect(subnet.broadcast).toBeNull();
  });

  it('treats /32 as a single host', () => {
    const subnet = subnetOf('192.0.2.5/32');
    expect(subnet.network).toBe('192.0.2.5');
    expect(subnet.firstHost).toBe('192.0.2.5');
    expect(subnet.lastHost).toBe('192.0.2.5');
    expect(subnet.usableHosts).toBe(1);
    expect(subnet.totalAddresses).toBe(1);
    expect(subnet.broadcast).toBeNull();
  });

  it('accepts a dotted netmask after a space or a slash', () => {
    expect(subnetOf('192.0.2.10 255.255.255.192').cidr).toBe('192.0.2.0/26');
    expect(subnetOf('192.0.2.10/255.255.255.192').cidr).toBe('192.0.2.0/26');
  });

  it('ignores surrounding space and space around the slash', () => {
    expect(subnetOf('  192.0.2.10 / 26  ').cidr).toBe('192.0.2.0/26');
  });

  it('explains what is missing or wrong', () => {
    expect(errorOf('')).toMatch(/Enter an address/);
    expect(errorOf('   ')).toMatch(/Enter an address/);
    expect(errorOf('192.0.2.10')).toMatch(/Add a prefix length/);
    expect(errorOf('192.0.2')).toMatch(/not an IPv4 address/);
    expect(errorOf('192.0.2.300/24')).toMatch(/not an IPv4 address/);
    expect(errorOf('192.0.2.10/33')).toMatch(/between 0 and 32/);
    expect(errorOf('192.0.2.10/abc')).toMatch(/valid netmask/);
    expect(errorOf('192.0.2.10/255.0.255.0')).toMatch(/valid netmask/);
    expect(errorOf('192.0.2.10/')).toMatch(/not an IPv4 address/);
  });
});
