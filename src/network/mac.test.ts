import { bytesToHex } from '@/encoding/utf8';

import {
  formatMac,
  formatMacDigits,
  isLocallyAdministeredMac,
  isMulticastMac,
  modifiedEui64,
  parseMac,
  parseMacDigits,
  parseMacPrefix,
} from './mac';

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

describe('formatMac', () => {
  const mac = Uint8Array.of(0x00, 0x00, 0x5e, 0x00, 0x53, 0xaf);

  it.each([
    [':', '00:00:5e:00:53:af'],
    ['-', '00-00-5e-00-53-af'],
    ['.', '0000.5e00.53af'],
    ['', '00005e0053af'],
  ] as const)('writes the separator %j', (separator, expected) => {
    expect(formatMac(mac, separator)).toBe(expected);
  });

  it('writes upper case when asked', () => {
    expect(formatMac(mac, '-', true)).toBe('00-00-5E-00-53-AF');
    expect(formatMac(mac, '.', true)).toBe('0000.5E00.53AF');
  });

  it('defaults to lowercase pairs separated by colons', () => {
    expect(formatMac(mac)).toBe('00:00:5e:00:53:af');
  });

  it('reads back what it writes', () => {
    for (const separator of [':', '-', '.', ''] as const) {
      expect(hex(parseMac(formatMac(mac, separator, true)))).toBe('00005e0053af');
    }
  });

  it('writes an EUI-64', () => {
    expect(formatMac(parseMac('00005eef10000001')!, '.')).toBe('0000.5eef.1000.0001');
  });
});

describe('parseMacPrefix', () => {
  it.each([
    ['00:00:5e', '00005e'],
    ['00-00-5E', '00005e'],
    ['00005e', '00005e'],
    ['0000.5e', '00005e'],
    [' 02 ', '02'],
    ['02:00:5e:00:53', '02005e0053'],
    ['0200.5e00.53', '02005e0053'],
    ['0200.5e00', '02005e00'],
  ])('reads %j', (text, expected) => {
    expect(hex(parseMacPrefix(text))).toBe(expected);
  });

  it.each([
    '',
    '0',
    '00:0',
    '00:00:5e:00:53:01',
    '00005e005301',
    '00:00-5e',
    '00005',
    '0g',
    '0000.5e00.5301',
    '00.00',
    '00 00 5e',
  ])('rejects %j', (text) => {
    expect(parseMacPrefix(text)).toBeNull();
  });
});

describe('isMulticastMac and isLocallyAdministeredMac', () => {
  it('read the two low bits of the first byte', () => {
    expect(isMulticastMac(Uint8Array.of(0x01))).toBe(true);
    expect(isMulticastMac(Uint8Array.of(0x02))).toBe(false);
    expect(isLocallyAdministeredMac(Uint8Array.of(0x02))).toBe(true);
    expect(isLocallyAdministeredMac(Uint8Array.of(0x01))).toBe(false);
    expect(isMulticastMac(new Uint8Array(0))).toBe(false);
  });
});

describe('parseMacDigits', () => {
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
    expect(parseMacDigits(text)).toBe(hex);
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
    expect(parseMacDigits(text)).toBe(hex);
  });

  it.each(['00:00-5e', '00:005e', '000:00:5e', '00::5e', '0000.5e00.5301.0000.0', '00005e00530100010', 'mac', '0x00'])(
    'rejects %j',
    (text) => {
      expect(parseMacDigits(text)).toBeNull();
    },
  );
});

describe('formatMacDigits', () => {
  it('writes each style', () => {
    expect(formatMacDigits('00005e005301')).toBe('00:00:5e:00:53:01');
    expect(formatMacDigits('00005e005301', '-', true)).toBe('00-00-5E-00-53-01');
    expect(formatMacDigits('00005E005301', '.')).toBe('0000.5e00.5301');
    expect(formatMacDigits('00005E005301', '')).toBe('00005e005301');
    expect(formatMacDigits('00005e0', '-', true)).toBe('00-00-5E-0');
    expect(formatMacDigits('00005e0', '.')).toBe('0000.5e0');
  });
});
