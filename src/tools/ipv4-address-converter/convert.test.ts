import { formatAddress, parseIpv4Mapped, parseIpv6, readAddress, type AddressForm, type ReadResult } from './convert';

const DOC = 0xc0000201; // 192.0.2.1

function read(input: string): { form: AddressForm; value: number } {
  const result = readAddress(input);
  if (result.state !== 'ok') throw new Error(`Expected an address for "${input}", got ${JSON.stringify(result)}`);
  return { form: result.form, value: result.value };
}

function errorOf(input: string): string {
  const result = readAddress(input);
  if (result.state !== 'error') throw new Error(`Expected an error for "${input}", got ${JSON.stringify(result)}`);
  return result.error;
}

function stateOf(input: string): ReadResult['state'] {
  return readAddress(input).state;
}

describe('readAddress', () => {
  it.each<[string, AddressForm]>([
    ['192.0.2.1', 'dotted-decimal'],
    ['3221225985', 'decimal'],
    ['0xC0000201', 'hex'],
    ['0xc0000201', 'hex'],
    ['0x00C0000201', 'hex'],
    ['c0.00.02.01', 'dotted-hex'],
    ['C0.0.2.1', 'dotted-hex'],
    ['0xc0.0x00.0x02.0x01', 'dotted-hex'],
    ['11000000.00000000.00000010.00000001', 'binary'],
    ['11000000 00000000 00000010 00000001', 'binary'],
    ['1100 0000 0000 0000 0000 0010 0000 0001', 'binary'],
    ['11000000_00000000_00000010_00000001', 'binary'],
    ['11000000000000000000001000000001', 'binary'],
    ['0b11000000000000000000001000000001', 'binary'],
    ['::ffff:192.0.2.1', 'ipv4-mapped'],
    ['::ffff:c000:201', 'ipv4-mapped'],
    ['::FFFF:C000:0201', 'ipv4-mapped'],
    ['0:0:0:0:0:ffff:c000:201', 'ipv4-mapped'],
    ['0000:0000:0000:0000:0000:ffff:192.0.2.1', 'ipv4-mapped'],
    ['0::ffff:192.0.2.1', 'ipv4-mapped'],
  ])('reads %p as %s', (input, form) => {
    expect(read(input)).toEqual({ form, value: DOC });
  });

  it('ignores surrounding space', () => {
    expect(read('  192.0.2.1 \n')).toEqual({ form: 'dotted-decimal', value: DOC });
  });

  it('reads the lowest and highest addresses in every form', () => {
    for (const input of ['0.0.0.0', '0', '0x0', '0x00.0x00.0x00.0x00', '0b0', '::ffff:0:0', '::ffff:0.0.0.0']) {
      expect(read(input).value).toBe(0);
    }
    for (const input of ['255.255.255.255', '4294967295', '0xFFFFFFFF', 'ff.ff.ff.ff', '1'.repeat(32), '::ffff:ffff:ffff']) {
      expect(read(input).value).toBe(0xffffffff);
    }
  });

  it('reads short numbers with a prefix', () => {
    expect(read('0x1')).toEqual({ form: 'hex', value: 1 });
    expect(read('0b101')).toEqual({ form: 'binary', value: 5 });
  });

  it('treats up to ten ones and zeros as a decimal number, and more as binary', () => {
    expect(read('1010101010')).toEqual({ form: 'decimal', value: 1010101010 });
    expect(readAddress('10101010101')).toEqual({ state: 'incomplete', form: 'binary' });
  });

  it('reads dotted digits as decimal; dotted hex needs a letter or 0x', () => {
    expect(read('10.10.10.10')).toEqual({ form: 'dotted-decimal', value: 0x0a0a0a0a });
    expect(read('0x10.0x10.0x10.0x10')).toEqual({ form: 'dotted-hex', value: 0x10101010 });
    expect(read('10.10.10.0a')).toEqual({ form: 'dotted-hex', value: 0x1010100a });
  });

  it('reads dotted parts of only ones and zeros as decimal unless a part is longer than 3 digits', () => {
    expect(read('10.0.0.1')).toEqual({ form: 'dotted-decimal', value: 0x0a000001 });
    expect(read('11.10.100.1').form).toBe('dotted-decimal');
  });

  it('is empty for blank input', () => {
    expect(readAddress('')).toEqual({ state: 'empty' });
    expect(readAddress('   ')).toEqual({ state: 'empty' });
  });

  it.each<[string, AddressForm]>([
    ['192.', 'dotted-decimal'],
    ['192.0.2', 'dotted-decimal'],
    ['192.0.2.', 'dotted-decimal'],
    ['0x', 'hex'],
    ['0b', 'binary'],
    ['c0', 'dotted-hex'],
    ['c0.00.', 'dotted-hex'],
    ['0xc0.0x', 'dotted-hex'],
    ['11000000.', 'binary'],
    ['11000000.0000', 'binary'],
    ['11000000 0000', 'binary'],
    ['::', 'ipv4-mapped'],
    ['::ff', 'ipv4-mapped'],
    ['::ffff', 'ipv4-mapped'],
    ['::ffff:', 'ipv4-mapped'],
    ['::ffff:c000', 'ipv4-mapped'],
    ['::ffff:192.0', 'ipv4-mapped'],
    ['0:0:0:0:0:', 'ipv4-mapped'],
  ])('treats %p as unfinished %s', (input, form) => {
    expect(readAddress(input)).toEqual({ state: 'incomplete', form });
  });

  // Typing a valid address one character at a time never shows an error on the way.
  it.each([
    '192.0.2.1',
    '203.0.113.255',
    '0xC0000201',
    'c0.00.02.01',
    '0xc0.0x00.0x02.0x01',
    '11000000.00000000.00000010.00000001',
    '11000000 00000000 00000010 00000001',
    '0b11000000000000000000001000000001',
    '::ffff:192.0.2.1',
    '::ffff:c000:201',
    '::ffff:203.0.113.7',
    '0:0:0:0:0:ffff:c000:201',
    '0:0:0:0:0:ffff:192.0.2.1',
    '0:0::ffff:c000:201',
  ])('never errors while %p is typed', (address) => {
    for (let length = 1; length <= address.length; length++) {
      expect([address.slice(0, length), stateOf(address.slice(0, length))]).not.toEqual([
        address.slice(0, length),
        'error',
      ]);
    }
  });

  it('refuses leading zeros in dotted decimal and says why', () => {
    expect(errorOf('192.0.02.1')).toBe('“02” has a leading zero: some systems read a number with a leading zero as octal. Remove it.');
    expect(errorOf('010.0.0.1')).toMatch(/octal/);
    expect(errorOf('192.0.2.00')).toMatch(/leading zero/);
    expect(errorOf('::ffff:192.0.2.01')).toMatch(/octal/);
  });

  it('refuses leading zeros in a decimal number', () => {
    expect(errorOf('03221225985')).toMatch(/octal/);
    expect(errorOf('00')).toMatch(/leading zero/);
  });

  it('refuses octets over 255', () => {
    expect(errorOf('192.0.2.256')).toBe('256 is over 255, the largest octet.');
    expect(errorOf('300.0.0.1')).toMatch(/over 255/);
    expect(errorOf('192.0.2.1000')).toMatch(/over 255/);
    expect(errorOf('::ffff:192.0.2.999')).toMatch(/over 255/);
  });

  it('refuses numbers over 2^32 - 1', () => {
    const tooLarge = 'That is over 4294967295 (0xFFFFFFFF), the largest IPv4 address.';
    expect(errorOf('4294967296')).toBe(tooLarge);
    expect(errorOf('99999999999')).toBe(tooLarge);
    expect(errorOf('0x100000000')).toBe(tooLarge);
    expect(errorOf('0b1' + '0'.repeat(32))).toBe(tooLarge);
  });

  it('explains other mistakes', () => {
    expect(errorOf('192.0.2.1.5')).toMatch(/four parts/);
    expect(errorOf('192..2.1')).toMatch(/missing between two dots/);
    expect(errorOf('.192.0.2')).toMatch(/missing between two dots/);
    expect(errorOf('0xc0g')).toMatch(/Hexadecimal digits/);
    expect(errorOf('c0000201')).toMatch(/Start a hexadecimal number with 0x/);
    expect(errorOf('c00.0.2.1')).toMatch(/more than two hex digits/);
    expect(errorOf('1' + '0'.repeat(32))).toMatch(/more than 32 bits/);
    expect(errorOf('1100.0000.0000.0000')).toMatch(/8 bits/);
    expect(errorOf('11000000.00000000.00000010.000000011')).toMatch(/8 bits/);
    expect(errorOf('0b102')).toMatch(/0 and 1/);
    expect(errorOf('192.0.2.x')).toMatch(/not an IPv4 address/);
    expect(errorOf('hello')).toMatch(/not an IPv4 address/);
    expect(errorOf('192 0 2 1')).toMatch(/not an IPv4 address/);
  });

  it.each(['::1', 'fe80::1', '2001:db8::1', '::ffff:1:2:3', '::192.0.2.1', '::ffff:c000:201:', ':::', '1:2'])(
    'refuses %p, which is not an IPv4-mapped address',
    (input) => {
      expect(errorOf(input)).toMatch(/IPv4-mapped/);
    },
  );
});

describe('parseIpv6', () => {
  it('expands :: and reads a dotted IPv4 ending', () => {
    expect(parseIpv6('2001:db8::1')).toEqual([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]);
    expect(parseIpv6('::')).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(parseIpv6('::ffff:192.0.2.1')).toEqual([0, 0, 0, 0, 0, 0xffff, 0xc000, 0x201]);
    expect(parseIpv6('0:0:0:0:0:ffff::')).toEqual([0, 0, 0, 0, 0, 0xffff, 0, 0]);
  });

  it.each(['1::2::3', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '1:2:3:4::5:6:7:8', '12345::', '192.0.2.1::', ':1:2:3:4:5:6:7', ''])(
    'rejects %p',
    (text) => {
      expect(parseIpv6(text)).toBeNull();
    },
  );
});

describe('parseIpv4Mapped', () => {
  it('only accepts addresses in ::ffff:0:0/96', () => {
    expect(parseIpv4Mapped('::ffff:192.0.2.1')).toBe(DOC);
    expect(parseIpv4Mapped('::ffff:0:192.0.2.1')).toBeNull();
    expect(parseIpv4Mapped('64:ff9b::192.0.2.1')).toBeNull();
    expect(parseIpv4Mapped('::fffe:192.0.2.1')).toBeNull();
  });
});

describe('formatAddress', () => {
  it('writes an address in every form', () => {
    expect(Object.fromEntries(formatAddress(DOC).map(({ key, value }) => [key, value]))).toEqual({
      'dotted-decimal': '192.0.2.1',
      decimal: '3221225985',
      hex: '0xC0000201',
      'dotted-hex': 'c0.00.02.01',
      binary: '11000000.00000000.00000010.00000001',
      'ipv4-mapped': '::ffff:192.0.2.1',
      'ipv4-mapped-hex': '::ffff:c000:201',
    });
  });

  it('pads the lowest address and writes the highest without overflow', () => {
    const lowest = formatAddress(0).map(({ value }) => value);
    expect(lowest).toEqual(['0.0.0.0', '0', '0x00000000', '00.00.00.00', '00000000.00000000.00000000.00000000', '::ffff:0.0.0.0', '::ffff:0:0']);
    const highest = formatAddress(0xffffffff).map(({ value }) => value);
    expect(highest).toContain('0xFFFFFFFF');
    expect(highest).toContain('::ffff:ffff:ffff');
  });

  it('round-trips through readAddress from every form', () => {
    for (const value of [0, 1, 0x7fffffff, 0x80000000, DOC, 0xcb007107, 0x10101010, 0xffffffff]) {
      for (const { key, value: written } of formatAddress(value)) {
        // Dotted hex with no letters reads as dotted decimal; 0x on each octet marks it as hex.
        const text = key === 'dotted-hex' && /^[\d.]+$/.test(written) ? written.replace(/\b(?=\d)/g, '0x') : written;
        expect([text, read(text).value]).toEqual([text, value]);
      }
    }
  });
});
