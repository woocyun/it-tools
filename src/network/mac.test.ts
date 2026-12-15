import { bytesToHex } from '@/encoding/utf8';

import { formatMac, modifiedEui64, parseMac, parseMacPrefix } from './mac';

const hex = (bytes: Uint8Array | null) => (bytes ? bytesToHex(bytes, '') : null);

// 00-00-5E-00-53-00 to 00-00-5E-00-53-FF are set aside for documentation (RFC 7042).
describe('parseMac', () => {
  it.each([
    '00:00:5e:00:53:01',
    '00-00-5E-00-53-01',
    '0000.5e00.5301',
    '00005E005301',
    '  00:00:5e:00:53:01 ',
  ])('reads %j', (text) => {
    expect(hex(parseMac(text))).toBe('00005e005301');
  });

  it('reads an EUI-64', () => {
    expect(hex(parseMac('00:00:5e:ef:10:00:00:01'))).toBe('00005eef10000001');
    expect(hex(parseMac('0000.5eef.1000.0001'))).toBe('00005eef10000001');
    expect(hex(parseMac('00005eef10000001'))).toBe('00005eef10000001');
  });

  it.each([
    '',
    '00:00:5e:00:53',
    '00:00:5e:00:53:01:02',
    '00:00:5e-00:53:01',
    '0:0:5e:0:53:1',
    '00:00:5e:00:53:0g',
    '00005e00530',
    '0000.5e00.530',
    '00 00 5e 00 53 01',
  ])('rejects %j', (text) => {
    expect(parseMac(text)).toBeNull();
  });
});

describe('modifiedEui64', () => {
  it('inserts ff:fe and inverts the universal/local bit', () => {
    // The example in RFC 4291 appendix A uses the company ID 34-56-78 and inverts its 0x02 bit.
    expect(hex(modifiedEui64(Uint8Array.of(0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde)))).toBe('365678fffe9abcde');
    expect(hex(modifiedEui64(parseMac('00:00:5e:00:53:01')!))).toBe('02005efffe005301');
    expect(hex(modifiedEui64(parseMac('02:00:5e:00:53:01')!))).toBe('00005efffe005301');
  });

  it('only inverts the bit of an EUI-64', () => {
    expect(hex(modifiedEui64(parseMac('00005eef10000001')!))).toBe('02005eef10000001');
  });

  it('does not change its input', () => {
    const mac = Uint8Array.of(0, 0, 0x5e, 0, 0x53, 1);
    modifiedEui64(mac);
    expect(hex(mac)).toBe('00005e005301');
  });
});

describe('parseMacPrefix', () => {
  it.each([
    ['00:00:5e:00:53:01', '00005e005301'],
    ['00-00-5E-00-53-01', '00005e005301'],
    ['00 00 5e 00 53 01', '00005e005301'],
    ['0000.5e00.5301', '00005e005301'],
    ['00005E005301', '00005e005301'],
    ['0:0:5e:0:53:1', '00005e005301'],
    ['00:00:5e:ef:10:00:00:01', '00005eef10000001'],
    ['0000.5eef.1000.0001', '00005eef10000001'],
  ])('reads a whole address %j', (text, hex) => {
    expect(parseMacPrefix(text)).toBe(hex);
  });

  it.each([
    ['', ''],
    ['  ', ''],
    ['0', '0'],
    ['00:00:5e', '00005e'],
    ['00:00:5e:', '00005e'],
    ['00:00:5e:0', '00005e0'],
    ['00:00:5e:0:', '00005e00'],
    ['0:0:5e', '00005e'],
    ['0000.5e', '00005e'],
    ['0000.', '0000'],
    ['00005e0', '00005e0'],
  ])('reads the start of an address %j', (text, hex) => {
    expect(parseMacPrefix(text)).toBe(hex);
  });

  it.each(['00:00-5e', '00:005e', '000:00:5e', '00::5e', '0000.5e00.5301.0000.0', '00005e00530100010', 'mac', '0x00'])(
    'rejects %j',
    (text) => {
      expect(parseMacPrefix(text)).toBeNull();
    },
  );
});

describe('formatMac', () => {
  it('writes each style', () => {
    expect(formatMac('00005e005301', 'colons')).toBe('00:00:5e:00:53:01');
    expect(formatMac('00005e005301', 'hyphens')).toBe('00-00-5E-00-53-01');
    expect(formatMac('00005E005301', 'dots')).toBe('0000.5e00.5301');
    expect(formatMac('00005E005301', 'plain')).toBe('00005e005301');
    expect(formatMac('00005e0', 'hyphens')).toBe('00-00-5E-0');
  });
});
