import { parseHost, serializeHost, type Host } from './host';

function hostOf(input: string, opaque = false): Host {
  const result = parseHost(input, opaque);
  if (!result.ok) throw new Error(`Expected a host for "${input}", got: ${result.error}`);
  return result.host;
}

function serialized(input: string, opaque = false): string {
  return serializeHost(hostOf(input, opaque));
}

function errorOf(input: string, opaque = false): string {
  const result = parseHost(input, opaque);
  if (result.ok) throw new Error(`Expected an error for "${input}"`);
  return result.error;
}

describe('parseHost', () => {
  describe('domains', () => {
    it('lowercases and percent-decodes', () => {
      expect(hostOf('Ex%61mple.COM')).toEqual({
        type: 'domain',
        ascii: 'example.com',
        certain: true,
        unicode: 'example.com',
      });
      expect(serialized('b%C3%BCcher.example')).toBe('xn--bcher-kva.example');
      expect(serializeHost(hostOf('xn--bcher-kva.example'), true)).toBe('bücher.example');
    });

    it('rejects forbidden code points, naming them', () => {
      expect(errorOf('exa mple.com')).toBe('A host name cannot contain a space.');
      expect(errorOf('ex<ample.com')).toBe('A host name cannot contain "<".');
      expect(errorOf('ex%zzample.com')).toBe('A host name cannot contain "%".');
      expect(errorOf('ex%2Fample.com')).toBe('A host name cannot contain "/".');
      expect(errorOf('ex%00ample.com')).toBe('A host name cannot contain the control character U+0000.');
      expect(errorOf('ex%E9mple.com')).toBe('The host name holds bytes that are not UTF-8.');
    });

    it('allows a label that starts with a digit', () => {
      expect(serialized('09.example')).toBe('09.example');
    });
  });

  describe('IPv4 addresses', () => {
    it.each([
      ['192.0.2.1', '192.0.2.1'],
      ['192.0.2.1.', '192.0.2.1'],
      ['0xC0.0x00.02.1', '192.0.2.1'],
      ['0300.0250.02.01', '192.168.2.1'],
      ['3221225985', '192.0.2.1'],
      ['192.0.513', '192.0.2.1'],
      ['192.513', '192.0.2.1'],
      ['4294967295', '255.255.255.255'],
      ['0x.0x.0', '0.0.0.0'],
      ['1.0x', '1.0.0.0'],
      ['\uff11\uff19\uff12.0.2.1', '192.0.2.1'],
    ])('reads %p as %p', (input, address) => {
      expect(hostOf(input).type).toBe('ipv4');
      expect(serialized(input)).toBe(address);
    });

    it('rejects a domain that ends in a number but is not an address', () => {
      expect(errorOf('192.0.2.300')).toBe('192.0.2.300 is not an IPv4 address: 300 is over 255.');
      expect(errorOf('192.0.300.1')).toBe('192.0.300.1 is not an IPv4 address: 300 is over 255.');
      expect(errorOf('4294967296')).toBe('4294967296 is not an IPv4 address: 4294967296 is too large for the last part.');
      expect(errorOf('1.2.3.4.5')).toBe('1.2.3.4.5 is not an IPv4 address: it has more than four parts.');
      expect(errorOf('1.2.3.09')).toBe('1.2.3.09 is not an IPv4 address: "09" is not a number.');
      expect(errorOf('example.0x')).toBe('example.0x is not an IPv4 address: "example" is not a number.');
      expect(errorOf('foo.09')).toBe('foo.09 is not an IPv4 address: "foo" is not a number.');
    });
  });

  describe('IPv6 addresses', () => {
    it.each([
      ['[2001:DB8::1]', '[2001:db8::1]'],
      ['[::]', '[::]'],
      ['[::1]', '[::1]'],
      ['[1:0:0:2:0:0:0:3]', '[1:0:0:2::3]'],
      ['[1:0:0:0:2:0:0:3]', '[1::2:0:0:3]'],
      ['[0:0:1:0:0:0:0:0]', '[0:0:1::]'],
      ['[1:2:3:4:5:6:7:0]', '[1:2:3:4:5:6:7:0]'],
      ['[2001:db8:0:0:1:0:0:1]', '[2001:db8::1:0:0:1]'],
      ['[::ffff:192.0.2.1]', '[::ffff:c000:201]'],
      ['[0000:0000:0000:0000:0000:0000:0000:0001]', '[::1]'],
    ])('reads %p as %p', (input, address) => {
      expect(hostOf(input).type).toBe('ipv6');
      expect(serialized(input)).toBe(address);
    });

    it.each([
      ['[2001:db8::1', 'The IPv6 address has no closing ].'],
      ['[::1]x', 'Only a port can follow the ] of an IPv6 address.'],
      ['[1::2::3]', '[1::2::3] is not an IPv6 address: it has :: more than once.'],
      ['[12345::]', '[12345::] is not an IPv6 address: a group has more than four hex digits.'],
      ['[g::]', '[g::] is not an IPv6 address: "g" is not a hex digit.'],
      ['[:1::]', '[:1::] is not an IPv6 address: it starts with a single colon.'],
      ['[1:]', '[1:] is not an IPv6 address: it ends with a single colon.'],
      ['[1:2:3:4:5:6:7]', '[1:2:3:4:5:6:7] is not an IPv6 address: it has fewer than eight groups and no ::.'],
      ['[1:2:3:4:5:6:7:8:9]', '[1:2:3:4:5:6:7:8:9] is not an IPv6 address: it has more than eight groups.'],
      ['[::1.2.3]', '[::1.2.3] is not an IPv6 address: its IPv4 part is not four numbers separated by dots.'],
      ['[::1.2.3.04]', '[::1.2.3.04] is not an IPv6 address: a number in its IPv4 part starts with 0.'],
      ['[::256.0.0.0]', '[::256.0.0.0] is not an IPv6 address: a number in its IPv4 part is over 255.'],
    ])('rejects %p', (input, error) => {
      expect(errorOf(input)).toBe(error);
    });
  });

  describe('opaque hosts', () => {
    it('keeps case and escapes, and escapes what is not ASCII', () => {
      expect(hostOf('EXAMPLE', true)).toEqual({ type: 'opaque', value: 'EXAMPLE' });
      expect(serialized('ex%61mple', true)).toBe('ex%61mple');
      expect(serialized('é', true)).toBe('%C3%A9');
    });

    it('may be empty', () => {
      expect(hostOf('', true)).toEqual({ type: 'empty' });
    });

    it('rejects forbidden code points, but not %', () => {
      expect(errorOf('a<b', true)).toBe('A host cannot contain "<".');
      expect(errorOf('a b', true)).toBe('A host cannot contain a space.');
    });

    it('still reads IPv6 addresses', () => {
      expect(serialized('[::1]', true)).toBe('[::1]');
    });
  });
});
