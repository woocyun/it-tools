import { formatIpv6, inIpv6Prefix, ipv6Groups, maskIpv6, parseIpv6, parseIpv6WithPrefix } from './ipv6';

/** Parses an address the test expects to be valid. */
function bytes(text: string): Uint8Array {
  const parsed = parseIpv6(text);
  if (!parsed) throw new Error(`Not an address: ${text}`);
  return parsed;
}

const canonical = (text: string) => formatIpv6(bytes(text));

describe('parseIpv6', () => {
  it('reads the full form', () => {
    expect(ipv6Groups(bytes('2001:0db8:0000:0000:0000:0000:0000:0001'))).toEqual([
      0x2001, 0xdb8, 0, 0, 0, 0, 0, 1,
    ]);
  });

  it('reads :: anywhere, standing for one or more zero groups', () => {
    expect(ipv6Groups(bytes('::'))).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(ipv6Groups(bytes('::1'))).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(ipv6Groups(bytes('fd00::'))).toEqual([0xfd00, 0, 0, 0, 0, 0, 0, 0]);
    expect(ipv6Groups(bytes('2001:db8::1:2'))).toEqual([0x2001, 0xdb8, 0, 0, 0, 0, 1, 2]);
    expect(ipv6Groups(bytes('1:2:3:4:5:6:7::'))).toEqual([1, 2, 3, 4, 5, 6, 7, 0]);
    expect(ipv6Groups(bytes('::2:3:4:5:6:7:8'))).toEqual([0, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('takes hex digits in either case', () => {
    expect(ipv6Groups(bytes('FD12:ABcd::'))).toEqual([0xfd12, 0xabcd, 0, 0, 0, 0, 0, 0]);
  });

  it('reads an IPv4 address in the last 32 bits', () => {
    expect(ipv6Groups(bytes('::ffff:192.0.2.1'))).toEqual([0, 0, 0, 0, 0, 0xffff, 0xc000, 0x0201]);
    expect(ipv6Groups(bytes('64:ff9b::198.51.100.7'))).toEqual([0x64, 0xff9b, 0, 0, 0, 0, 0xc633, 0x6407]);
    expect(ipv6Groups(bytes('1:2:3:4:5:6:192.0.2.1'))).toEqual([1, 2, 3, 4, 5, 6, 0xc000, 0x0201]);
  });

  it.each([
    '',
    ':',
    ':::',
    '1::2::3',
    ':1::',
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3:4:5:6:7::8',
    '1:2:3:4::5:6:7:8',
    '12345::',
    'g::',
    '2001:db8::1 ',
    '2001:db8::/32',
    'fe80::1%en0',
    '::192.0.2',
    '::192.0.2.256',
    '::192.0.02.1',
    '192.0.2.1::',
    '::1.2.3.4:5',
  ])('rejects %j', (text) => {
    expect(parseIpv6(text)).toBeNull();
  });
});

describe('formatIpv6 (RFC 5952)', () => {
  it('drops leading zeros and writes lowercase', () => {
    expect(canonical('2001:0DB8:0000:0000:0000:0000:0000:0001')).toBe('2001:db8::1');
    expect(canonical('2001:db8:aaaa:bbbb:cccc:dddd:eeee:0001')).toBe('2001:db8:aaaa:bbbb:cccc:dddd:eeee:1');
    expect(canonical('FD00:00AB:0CDE::')).toBe('fd00:ab:cde::');
  });

  it('shortens as much as possible with ::', () => {
    expect(canonical('2001:db8:0:0:0:0:2:1')).toBe('2001:db8::2:1');
    expect(canonical('2001:db8::0:1')).toBe('2001:db8::1');
    expect(canonical('0:0:0:0:0:0:0:0')).toBe('::');
    expect(canonical('0:0:0:0:0:0:0:1')).toBe('::1');
    expect(canonical('1:0:0:0:0:0:0:0')).toBe('1::');
  });

  it('does not use :: for a single zero group', () => {
    expect(canonical('2001:db8:0:1:1:1:1:1')).toBe('2001:db8:0:1:1:1:1:1');
    expect(canonical('2001:db8::1:1:1:1:1')).toBe('2001:db8:0:1:1:1:1:1');
  });

  it('shortens the longest run of zeros', () => {
    expect(canonical('2001:0:0:1:0:0:0:1')).toBe('2001:0:0:1::1');
  });

  it('shortens the first run when two are equally long', () => {
    expect(canonical('2001:db8:0:0:1:0:0:1')).toBe('2001:db8::1:0:0:1');
  });

  it('writes IPv4-mapped addresses with a dotted tail', () => {
    expect(canonical('::ffff:c000:201')).toBe('::ffff:192.0.2.1');
    // Other addresses with IPv4 in them are written in hex.
    expect(canonical('64:ff9b::198.51.100.7')).toBe('64:ff9b::c633:6407');
  });

  it('round-trips its own output', () => {
    for (const text of ['::', '::1', 'fd12:3456:789a::', 'fd12:3456:789a:ffff::', '2001:db8:0:1::', '::ffff:192.0.2.1']) {
      expect(canonical(text)).toBe(text);
    }
  });

  it('refuses the wrong number of bytes', () => {
    expect(() => formatIpv6(new Uint8Array(4))).toThrow('Expected 16 bytes');
  });
});

describe('parseIpv6WithPrefix', () => {
  it('reads an address alone or with a prefix length', () => {
    expect(parseIpv6WithPrefix('fd12::1')?.prefix).toBeNull();
    expect(parseIpv6WithPrefix('  fd12:3456:789a::/48 ')?.prefix).toBe(48);
    expect(parseIpv6WithPrefix('::/0')?.prefix).toBe(0);
    expect(parseIpv6WithPrefix('::1/128')?.prefix).toBe(128);
  });

  it.each(['fd12::/129', 'fd12::/', 'fd12::/048', 'fd12::/4.8', 'fd12::/-1', 'fd12::/48/64', '/48'])(
    'rejects %j',
    (text) => {
      expect(parseIpv6WithPrefix(text)).toBeNull();
    },
  );
});

describe('maskIpv6 and inIpv6Prefix', () => {
  it('keeps only the prefix bits', () => {
    const address = bytes('fd12:3456:789a:1:2:3:4:5');
    expect(formatIpv6(maskIpv6(address, 48))).toBe('fd12:3456:789a::');
    expect(formatIpv6(maskIpv6(address, 64))).toBe('fd12:3456:789a:1::');
    expect(formatIpv6(maskIpv6(address, 7))).toBe('fc00::');
    expect(formatIpv6(maskIpv6(address, 0))).toBe('::');
    expect(formatIpv6(maskIpv6(address, 128))).toBe('fd12:3456:789a:1:2:3:4:5');
  });

  it('tests membership of a prefix', () => {
    expect(inIpv6Prefix(bytes('fd12::1'), bytes('fc00::'), 7)).toBe(true);
    expect(inIpv6Prefix(bytes('fc12::1'), bytes('fd00::'), 8)).toBe(false);
    expect(inIpv6Prefix(bytes('fe80::1'), bytes('fc00::'), 7)).toBe(false);
  });
});
