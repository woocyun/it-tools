/// <reference types="node" />

import { createHash } from 'node:crypto';

import type { DigestBytes } from '@/crypto/hmac';
import type { RandomBytes } from '@/crypto/random';
import { bytesToHex } from '@/encoding/utf8';

import { checkUla, eui64ForHash, ntpTimestamp, randomGlobalId, sha1GlobalId, ulaPrefix } from './ula';

/** The app hashes on the device; Node's implementation stands in for it here. */
const nodeDigest: DigestBytes = async (algorithm, data) => {
  if (algorithm !== 'SHA-1') throw new Error(`Unexpected ${algorithm}`);
  return new Uint8Array(createHash('sha1').update(data).digest());
};

/** A fixed random source: 0x12, 0x34, 0x56, ... so results are the same every run. */
const fixed: RandomBytes = (count) => Uint8Array.from({ length: count }, (_, index) => (0x12 + index * 0x22) & 0xff);

const hex = (bytes: Uint8Array) => bytesToHex(bytes, '');

describe('ulaPrefix', () => {
  it('puts fd and the Global ID in front of the subnets', () => {
    expect(ulaPrefix(Uint8Array.of(0x12, 0x34, 0x56, 0x78, 0x9a))).toEqual({
      globalId: '123456789a',
      prefix: 'fd12:3456:789a::/48',
      firstSubnet: 'fd12:3456:789a::/64',
      lastSubnet: 'fd12:3456:789a:ffff::/64',
    });
  });

  it('writes the prefix in canonical form', () => {
    expect(ulaPrefix(Uint8Array.of(0x00, 0x0a, 0x00, 0x00, 0x0b)).prefix).toBe('fd00:a00:b::/48');
    expect(ulaPrefix(Uint8Array.of(0, 0, 0, 0, 0)).prefix).toBe('fd00::/48');
    expect(ulaPrefix(Uint8Array.of(0, 0, 0, 0, 0)).lastSubnet).toBe('fd00:0:0:ffff::/64');
    expect(ulaPrefix(Uint8Array.of(0xab, 0xcd, 0, 0, 0)).prefix).toBe('fdab:cd00::/48');
    expect(ulaPrefix(Uint8Array.of(0xff, 0xff, 0xff, 0xff, 0xff)).lastSubnet).toBe('fdff:ffff:ffff:ffff::/64');
  });

  it('refuses a Global ID of the wrong length', () => {
    expect(() => ulaPrefix(new Uint8Array(4))).toThrow('Expected 5 bytes');
  });
});

describe('randomGlobalId', () => {
  it('takes 40 bits from the random source', () => {
    expect(hex(randomGlobalId(fixed))).toBe('123456789a');
    expect(ulaPrefix(randomGlobalId(fixed)).prefix).toBe('fd12:3456:789a::/48');
  });

  it('refuses a random source that returns too few bytes', () => {
    expect(() => randomGlobalId(() => new Uint8Array(3))).toThrow('returned 3 bytes');
  });
});

describe('ntpTimestamp', () => {
  it('counts seconds from 1900', () => {
    expect(hex(ntpTimestamp(0))).toBe('83aa7e8000000000');
    // 2026-01-01T00:00:00Z
    expect(hex(ntpTimestamp(Date.UTC(2026, 0, 1)))).toBe('ed00378000000000');
  });

  it('puts the milliseconds in the fraction', () => {
    expect(hex(ntpTimestamp(Date.UTC(2026, 0, 1) + 500))).toBe('ed00378080000000');
    expect(hex(ntpTimestamp(Date.UTC(2026, 0, 1) + 250.9))).toBe('ed00378040000000');
  });

  it('wraps into the next era after 2036', () => {
    // 2036-02-07T06:28:16Z is the start of NTP era 1.
    expect(hex(ntpTimestamp(2085978496000))).toBe('0000000000000000');
  });
});

describe('sha1GlobalId', () => {
  const eui64 = Uint8Array.of(0x02, 0x00, 0x5e, 0xff, 0xfe, 0x00, 0x53, 0x01);

  it('keeps the last 40 bits of SHA-1 of the time and the EUI-64', async () => {
    // SHA-1(ed003780 00000000 02005efffe005301) = dce9f27ee7226379d25375d5dfed1f3f4a44b523
    const globalId = await sha1GlobalId(Date.UTC(2026, 0, 1), eui64, nodeDigest);
    expect(hex(globalId)).toBe('3f4a44b523');
    expect(ulaPrefix(globalId).prefix).toBe('fd3f:4a44:b523::/48');
  });

  it('hashes exactly the 16 key bytes', async () => {
    const seen: string[] = [];
    const spy: DigestBytes = async (algorithm, data) => {
      seen.push(hex(data));
      return nodeDigest(algorithm, data);
    };
    await sha1GlobalId(Date.UTC(2026, 0, 1) + 500, eui64, spy);
    expect(seen).toEqual(['ed0037808000000002005efffe005301']);
  });

  it('gives a different ID at a different time', async () => {
    const first = await sha1GlobalId(Date.UTC(2026, 0, 1), eui64, nodeDigest);
    const second = await sha1GlobalId(Date.UTC(2026, 0, 1) + 1, eui64, nodeDigest);
    expect(hex(first)).not.toBe(hex(second));
  });

  it('refuses an identifier that is not 8 bytes', async () => {
    await expect(sha1GlobalId(0, new Uint8Array(6), nodeDigest)).rejects.toThrow('8-byte EUI-64');
  });

  it('refuses a digest of the wrong length', async () => {
    const broken: DigestBytes = async () => new Uint8Array(16);
    await expect(sha1GlobalId(0, eui64, broken)).rejects.toThrow('SHA-1 returned 16 bytes');
  });
});

describe('eui64ForHash', () => {
  it('uses the modified EUI-64 of a MAC address', () => {
    expect(hex(eui64ForHash(Uint8Array.of(0, 0, 0x5e, 0, 0x53, 1), fixed))).toBe('02005efffe005301');
  });

  it('uses random bits when there is no MAC address', () => {
    expect(hex(eui64ForHash(null, fixed))).toBe('123456789abcde00');
  });
});

describe('checkUla', () => {
  it('splits a ULA into its parts', () => {
    expect(checkUla('fd12:3456:789a:1::42')).toEqual({
      kind: 'ula',
      prefix: {
        globalId: '123456789a',
        prefix: 'fd12:3456:789a::/48',
        firstSubnet: 'fd12:3456:789a::/64',
        lastSubnet: 'fd12:3456:789a:ffff::/64',
      },
      subnetId: '0001',
      subnet: 'fd12:3456:789a:1::/64',
      interfaceId: '::42',
      warnings: [],
    });
  });

  it('reads a prefix, in any case and with spaces around it', () => {
    const result = checkUla('  FD12:3456:789A::/48 ');
    expect(result.kind).toBe('ula');
    if (result.kind !== 'ula') return;
    expect(result.prefix.prefix).toBe('fd12:3456:789a::/48');
    expect(result.subnetId).toBe('0000');
    expect(result.interfaceId).toBeNull();
  });

  it('writes the interface ID in canonical form', () => {
    const result = checkUla('fd12:3456:789a:ff00:0:0:0:1');
    expect(result.kind === 'ula' && result.interfaceId).toBe('::1');
    expect(result.kind === 'ula' && result.subnetId).toBe('ff00');
    const full = checkUla('fd12:3456:789a:ff00:1:2:3:4');
    expect(full.kind === 'ula' && full.interfaceId).toBe('::1:2:3:4');
  });

  it('warns about an all-zero Global ID', () => {
    const result = checkUla('fd00::1');
    expect(result.kind === 'ula' && result.warnings).toEqual([
      'The Global ID is all zeros, so it was not chosen at random and may clash with other networks.',
    ]);
  });

  it('warns about a prefix wider than /48', () => {
    const result = checkUla('fd00:1::/16');
    expect(result.kind === 'ula' && result.warnings[0]).toMatch('A /16 is wider than one ULA /48');
  });

  it('says fc00::/8 is reserved', () => {
    expect(checkUla('fc12:3456:789a::/48')).toEqual({ kind: 'reserved', address: 'fc12:3456:789a::/48' });
    expect(checkUla('FC00:0:0:0:0:0:0:1')).toEqual({ kind: 'reserved', address: 'fc00::1' });
  });

  it.each([
    ['fe80::1', 'a link-local address (fe80::/10)'],
    ['2001:db8::1', 'a documentation address (2001:db8::/32)'],
    ['2001:db9::1', 'a global unicast address (2000::/3)'],
    ['ff02::1', 'a multicast address (ff00::/8)'],
    ['::1', 'the loopback address'],
    ['::', 'the unspecified address'],
    ['::ffff:192.0.2.1', 'an IPv4-mapped address'],
    ['fb00::1', 'not in any of the common unicast ranges'],
  ])('says what %s is when it is not a ULA', (text, description) => {
    expect(checkUla(text)).toMatchObject({ kind: 'other', description });
  });

  it('writes a non-ULA address in canonical form with its prefix length', () => {
    expect(checkUla('2001:0DB8:0:0::/32')).toMatchObject({ kind: 'other', address: '2001:db8::/32' });
  });

  it('rejects text that is not an address', () => {
    expect(checkUla('')).toEqual({ kind: 'invalid', error: 'Enter an IPv6 address or prefix.' });
    expect(checkUla('fd12::3456::1').kind).toBe('invalid');
    expect(checkUla('fd12::/129').kind).toBe('invalid');
    expect(checkUla('192.0.2.1').kind).toBe('invalid');
  });
});
