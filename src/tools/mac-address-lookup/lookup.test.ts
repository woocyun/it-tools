import {
  addressBits,
  addressForms,
  buildVendorTable,
  findAssignments,
  formatFirstOctet,
  lookupMac,
  REGISTRATION_AUTHORITY,
  vendorTable,
  type MacLookup,
  type VendorTable,
} from './lookup';
import { MA_L, MA_M, MA_S, NAMES, VENDOR_DATA_DATE } from './vendor-table';

// A small table in the generated format. Strings are split at odd places on purpose: only their concatenation counts.
const fixture = buildVendorTable({
  VENDOR_DATA_DATE: '2026-01-02',
  NAMES: ['Example Phones\nIEEE Registration Authority\nExample Sensors\nExam', 'ple Cameras\nFirst\tSecond\nICANN\n'],
  MA_L: ['00005E005001B63000', '0800', '3000470B3D5001C85CE2001'],
  MA_M: ['C85CE27002'],
  MA_S: ['70B3D59F3001', '70B3D5A12003'],
});
const table = () => fixture;
const noTable = (): VendorTable => {
  throw new Error('The table should not be needed');
};

function ok(result: MacLookup) {
  if (result.kind !== 'ok') throw new Error(`Expected a result, got ${JSON.stringify(result)}`);
  return result;
}

const vendorOf = (text: string) => ok(lookupMac(text, table)).vendor;
const organizationsOf = (text: string) => {
  const vendor = vendorOf(text);
  return vendor.kind === 'found' ? vendor.assignments.map((a) => [a.registry, a.assignment, ...a.organizations]) : vendor;
};

describe('buildVendorTable', () => {
  it('joins the strings and splits the names', () => {
    expect(fixture.names).toEqual([
      'Example Phones',
      REGISTRATION_AUTHORITY,
      'Example Sensors',
      'Example Cameras',
      'First\tSecond',
      'ICANN',
    ]);
    expect(fixture.records['MA-L']).toBe('00005E005001B630000800300047' + '0B3D5001C85CE2001');
  });
});

describe('findAssignments', () => {
  it('finds the first and last records and misses between them', () => {
    expect(findAssignments(fixture, '00005e').map((a) => a.organizations)).toEqual([['ICANN']]);
    expect(findAssignments(fixture, 'c85ce2')[0].assignment).toBe('C8-5C-E2');
    expect(findAssignments(fixture, '00005d')).toEqual([]);
    expect(findAssignments(fixture, '00005f')).toEqual([]);
    expect(findAssignments(fixture, 'ffffff')).toEqual([]);
  });

  it('gives the size of each block', () => {
    expect(findAssignments(fixture, '70b3d5a12345').map((a) => [a.registry, a.size])).toEqual([
      ['MA-S', 4096],
      ['MA-L', 16777216],
    ]);
    expect(findAssignments(fixture, 'c85ce27')[0].size).toBe(1048576);
  });
});

describe('lookupMac', () => {
  it('finds an MA-L assignment', () => {
    expect(organizationsOf('00:1b:63:84:45:e6')).toEqual([['MA-L', '00-1B-63', 'Example Phones']]);
  });

  it('prefers the longest prefix: MA-S, then MA-M, then MA-L', () => {
    expect(organizationsOf('70-B3-D5-A1-2F-FF')).toEqual([
      ['MA-S', '70-B3-D5-A1-2', 'Example Cameras'],
      ['MA-L', '70-B3-D5', REGISTRATION_AUTHORITY],
    ]);
    expect(organizationsOf('c85c.e27a.bcde')).toEqual([
      ['MA-M', 'C8-5C-E2-7', 'Example Sensors'],
      ['MA-L', 'C8-5C-E2', REGISTRATION_AUTHORITY],
    ]);
    // An MA-S assignment held by the Registration Authority itself is still an assignment.
    expect(organizationsOf('70b3d59f3000')).toEqual([
      ['MA-S', '70-B3-D5-9F-3', REGISTRATION_AUTHORITY],
      ['MA-L', '70-B3-D5', REGISTRATION_AUTHORITY],
    ]);
  });

  it('lists every organization of an assignment given to several', () => {
    expect(organizationsOf('08:00:30:00:00:01')).toEqual([['MA-L', '08-00-30', 'First', 'Second']]);
  });

  it('asks for more digits inside a divided block', () => {
    expect(vendorOf('c8:5c:e2')).toMatchObject({ kind: 'more-digits', digits: 7, block: { assignment: 'C8-5C-E2' } });
    expect(vendorOf('70:b3:d5:a1')).toMatchObject({ kind: 'more-digits', digits: 9 });
    expect(organizationsOf('70:b3:d5:a1:2')).toEqual([
      ['MA-S', '70-B3-D5-A1-2', 'Example Cameras'],
      ['MA-L', '70-B3-D5', REGISTRATION_AUTHORITY],
    ]);
  });

  it('reports a divided block with no matching part', () => {
    expect(vendorOf('70:b3:d5:ff:00:00')).toMatchObject({ kind: 'not-found', block: { assignment: '70-B3-D5' } });
    expect(vendorOf('c8:5c:e2:8')).toMatchObject({ kind: 'more-digits', digits: 9 });
  });

  it('reports an unassigned prefix', () => {
    expect(vendorOf('10:34:56:78:9a:bc')).toEqual({ kind: 'not-found' });
  });

  it('has no vendor for a locally administered address and does not read the table', () => {
    const result = ok(lookupMac('02:00:5e:10:00:01', noTable));
    expect(result.bits).toEqual({ firstOctet: 2, group: false, local: true });
    expect(result.vendor).toEqual({ kind: 'local' });
    // A random private Wi-Fi address can have any of x2, x6, xA or xE as its first octet.
    for (const first of ['d2', 'd6', 'da', 'de']) {
      expect(ok(lookupMac(`${first}:12:34:56:78:9a`, noTable)).vendor).toEqual({ kind: 'local' });
    }
  });

  it('looks up a group address under its unicast block', () => {
    const result = ok(lookupMac('01:00:5e:00:00:fb', table));
    expect(result.bits).toEqual({ firstOctet: 1, group: true, local: false });
    expect(result.special).toMatch(/IPv4 multicast/);
    expect(organizationsOf('01:00:5e:00:00:fb')).toEqual([['MA-L', '00-00-5E', 'ICANN']]);
  });

  it('names well-known addresses', () => {
    expect(ok(lookupMac('ff:ff:ff:ff:ff:ff', noTable)).special).toMatch(/broadcast/);
    expect(ok(lookupMac('ff:ff:ff:ff:ff:fe', noTable)).special).toBeUndefined();
    expect(ok(lookupMac('33:33:00:00:00:01', noTable)).special).toMatch(/IPv6 multicast/);
    expect(ok(lookupMac('01:80:c2:00:00:0e', table)).special).toMatch(/IEEE 802\.1/);
    expect(ok(lookupMac('01:80:c2:00:00:10', table)).special).toBeUndefined();
    expect(ok(lookupMac('00:00:5e:00:53:01', table)).special).toMatch(/documentation/);
    // 01-00-5E-80-00-00 and up are not IPv4 multicast, and three octets are not enough to tell.
    expect(ok(lookupMac('01:00:5e:80:00:00', table)).special).toBeUndefined();
    expect(ok(lookupMac('01:00:5e', table)).special).toBeUndefined();
  });

  it('reads every common format and case', () => {
    for (const text of ['00:1B:63:84:45:E6', '00-1b-63-84-45-e6', '001b.6384.45e6', '001B638445E6', '0:1b:63:84:45:e6']) {
      const result = ok(lookupMac(text, table));
      expect(result).toMatchObject({ hex: '001b638445e6', complete: true });
    }
    expect(ok(lookupMac('00:1b:63:84:45:e6:00:01', table))).toMatchObject({ hex: '001b638445e60001', complete: true });
  });

  it('looks up a partial address of three octets or more', () => {
    expect(ok(lookupMac('00:1b:63', table))).toMatchObject({ hex: '001b63', complete: false });
    expect(ok(lookupMac('00-1B-63-', table))).toMatchObject({ hex: '001b63', complete: false });
    expect(organizationsOf('001b63')).toEqual([['MA-L', '00-1B-63', 'Example Phones']]);
  });

  it('waits for three octets', () => {
    expect(lookupMac('', noTable)).toEqual({ kind: 'empty' });
    expect(lookupMac('   ', noTable)).toEqual({ kind: 'empty' });
    expect(lookupMac('00:1b', noTable)).toEqual({ kind: 'short', hex: '001b' });
    expect(lookupMac('00:1b:6', noTable)).toEqual({ kind: 'short', hex: '001b6' });
  });

  it('rejects text that is not a MAC address', () => {
    for (const text of ['00:1b:63:84:45:e6:00:01:02', '00:1b-63', 'hello', '001.b63', '00:1b:633', '0x001b63']) {
      expect(lookupMac(text, noTable)).toMatchObject({ kind: 'invalid' });
    }
  });
});

describe('addressBits', () => {
  it('reads the I/G and U/L bits of the first octet', () => {
    expect(addressBits('001b63')).toEqual({ firstOctet: 0x00, group: false, local: false });
    expect(addressBits('011b63')).toEqual({ firstOctet: 0x01, group: true, local: false });
    expect(addressBits('021b63')).toEqual({ firstOctet: 0x02, group: false, local: true });
    expect(addressBits('ff1b63')).toEqual({ firstOctet: 0xff, group: true, local: true });
  });
});

describe('formatFirstOctet', () => {
  it('sets the two low bits apart', () => {
    expect(formatFirstOctet(0x00)).toBe('0000 00|00');
    expect(formatFirstOctet(0xda)).toBe('1101 10|10');
    expect(formatFirstOctet(0x33)).toBe('0011 00|11');
  });
});

describe('addressForms', () => {
  it('writes a whole address in each style', () => {
    expect(addressForms('001b638445e6', true)).toEqual([
      { label: 'Colons', value: '00:1b:63:84:45:e6' },
      { label: 'Hyphens', value: '00-1B-63-84-45-E6' },
      { label: 'Dots', value: '001b.6384.45e6' },
      { label: 'Plain', value: '001b638445e6' },
    ]);
  });

  it('writes a partial address as a prefix', () => {
    expect(addressForms('001b638', false)).toEqual([{ label: 'Prefix', value: '00-1B-63-8' }]);
  });
});

describe('the generated table', () => {
  const real = vendorTable();
  const organization = (hex: string) => findAssignments(real, hex)[0];

  it('records the download date', () => {
    expect(VENDOR_DATA_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(real.date).toBe(VENDOR_DATA_DATE);
  });

  it.each([
    ['MA-L', 6, MA_L],
    ['MA-M', 7, MA_M],
    ['MA-S', 9, MA_S],
  ] as const)('keeps the %s records sorted, unique and in range', (registry, digits, strings) => {
    const records = strings.join('');
    const width = digits + 3;
    expect(records.length % width).toBe(0);
    expect(records).toMatch(new RegExp(`^([0-9A-F]{${digits}}[0-9A-Z]{3})+$`));
    for (let i = width; i < records.length; i += width) {
      const previous = records.slice(i - width, i - 3);
      const current = records.slice(i, i + digits);
      if (previous >= current) throw new Error(`${registry} out of order at ${current}`);
      if (parseInt(records.slice(i + digits, i + width), 36) >= real.names.length) throw new Error(`Bad index`);
    }
    expect(NAMES.join('').endsWith('\n')).toBe(true);
  });

  it('finds well-known MA-L assignments', () => {
    expect(organization('001b63')).toMatchObject({ registry: 'MA-L', assignment: '00-1B-63', organizations: ['Apple, Inc.'] });
    expect(organization('00005e').organizations).toEqual(['ICANN, IANA Department']);
    expect(organization('080027').organizations).toEqual(['PCS Systemtechnik GmbH']);
    expect(organization('001c42').organizations).toEqual(['Parallels, Inc.']);
    expect(organization('0050c2').organizations).toEqual([REGISTRATION_AUTHORITY]);
  });

  it('finds MA-M and MA-S assignments inside the Registration Authority blocks', () => {
    expect(findAssignments(real, '70b3d59f3').map((a) => a.registry)).toEqual(['MA-S', 'MA-L']);
    expect(organization('70b3d59f3').organizations).toEqual([REGISTRATION_AUTHORITY]);
    expect(organization('c85ce27')).toMatchObject({ registry: 'MA-M', assignment: 'C8-5C-E2-7' });
    expect(organization('c85ce27').organizations[0]).not.toBe(REGISTRATION_AUTHORITY);
  });

  it('keeps every organization of the assignments listed more than once', () => {
    expect(organization('080030').organizations.length).toBeGreaterThan(1);
  });

  it('looks a multicast address up under its block', () => {
    expect(lookupMac('01:00:5E:00:00:FB', vendorTable)).toMatchObject({
      vendor: { kind: 'found', assignments: [{ assignment: '00-00-5E', organizations: ['ICANN, IANA Department'] }] },
    });
  });
});
