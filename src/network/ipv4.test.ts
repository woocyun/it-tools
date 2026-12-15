import { formatIpv4, ipv4Octets, MAX_IPV4, parseIpv4 } from './ipv4';

describe('parseIpv4', () => {
  it('reads dotted decimal as an unsigned 32-bit number', () => {
    expect(parseIpv4('0.0.0.0')).toBe(0);
    expect(parseIpv4('192.0.2.10')).toBe(0xc000020a);
    expect(parseIpv4('255.255.255.255')).toBe(MAX_IPV4);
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

describe('ipv4Octets', () => {
  it('splits an address into its octets, most significant first', () => {
    expect(ipv4Octets(0xc0000201)).toEqual([192, 0, 2, 1]);
    expect(ipv4Octets(MAX_IPV4)).toEqual([255, 255, 255, 255]);
  });
});
