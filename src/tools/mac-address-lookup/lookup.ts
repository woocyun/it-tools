import { formatMacDigits, parseMacDigits } from '@/network/mac';

import type * as GeneratedTable from './vendor-table';

/** The IEEE registries of MAC address blocks, from the largest blocks to the smallest. */
export type RegistryId = 'MA-L' | 'MA-M' | 'MA-S';

const REGISTRIES: readonly { id: RegistryId; digits: number }[] = [
  { id: 'MA-L', digits: 6 },
  { id: 'MA-M', digits: 7 },
  { id: 'MA-S', digits: 9 },
];

/** Hex digits needed before anything is looked up: three octets, an MA-L assignment. */
export const MIN_DIGITS = 6;

/** Name indexes in the generated table are this many base-36 digits. */
const INDEX_DIGITS = 3;

/** The data of `vendor-table.ts`, or a smaller table of the same shape for tests. */
export type VendorData = Pick<typeof GeneratedTable, 'VENDOR_DATA_DATE' | 'NAMES' | 'MA_L' | 'MA_M' | 'MA_S'>;

export type VendorTable = {
  /** The day the registries were downloaded, `YYYY-MM-DD`. */
  date: string;
  names: readonly string[];
  /** Per registry, the sorted fixed-width records joined into one string. */
  records: Readonly<Record<RegistryId, string>>;
};

/** Joins the generated strings and splits the names. Lookups then search the records in place. */
export function buildVendorTable(data: VendorData): VendorTable {
  const names = data.NAMES.join('').split('\n');
  names.pop();
  return { date: data.VENDOR_DATA_DATE, names, records: { 'MA-L': data.MA_L.join(''), 'MA-M': data.MA_M.join(''), 'MA-S': data.MA_S.join('') } };
}

let loaded: VendorTable | undefined;

/**
 * The table of the IEEE registries, read the first time it is needed, so that opening the app does not pay for it.
 * `require` here (instead of an import at the top) keeps the table's module from running until then.
 */
export function vendorTable(): VendorTable {
  if (!loaded) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const data: VendorData = require('./vendor-table');
    loaded = buildVendorTable(data);
  }
  return loaded;
}

/** Binary search for an assignment (uppercase hex) among fixed-width records. Returns the name index or -1. */
function findRecord(records: string, digits: number, assignment: string): number {
  const width = digits + INDEX_DIGITS;
  let low = 0;
  let high = records.length / width - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const prefix = records.slice(middle * width, middle * width + digits);
    if (prefix === assignment) return parseInt(records.slice(middle * width + digits, (middle + 1) * width), 36);
    if (prefix < assignment) low = middle + 1;
    else high = middle - 1;
  }
  return -1;
}

export type Assignment = {
  registry: RegistryId;
  /** The assignment in the IEEE's style, such as `00-1B-63` or `70-B3-D5-0`. */
  assignment: string;
  /** Usually one; a few early assignments are listed for several organizations. */
  organizations: string[];
  /** Addresses in the block: 2^24, 2^20 or 2^12. */
  size: number;
};

/**
 * Looks up hex digits (at least `MIN_DIGITS`) in each registry and returns the matches, the longest (most specific)
 * first. An MA-M or MA-S block lies inside an MA-L block assigned to the IEEE Registration Authority itself.
 */
export function findAssignments(table: VendorTable, hex: string): Assignment[] {
  const upper = hex.toUpperCase();
  const found: Assignment[] = [];
  for (const { id, digits } of REGISTRIES) {
    if (upper.length < digits) continue;
    const index = findRecord(table.records[id], digits, upper.slice(0, digits));
    if (index < 0) continue;
    found.unshift({
      registry: id,
      assignment: formatMacDigits(upper.slice(0, digits), '-', true),
      organizations: table.names[index].split('\t'),
      size: 2 ** (48 - digits * 4),
    });
  }
  return found;
}

/** The organization name of the MA-L blocks that the IEEE divides into MA-M and MA-S assignments. */
export const REGISTRATION_AUTHORITY = 'IEEE Registration Authority';

/** What the two low bits of the first octet say. */
export type AddressBits = {
  firstOctet: number;
  /** I/G bit (0x01): a group (multicast or broadcast) address rather than one interface's. */
  group: boolean;
  /** U/L bit (0x02): set locally, by software or an administrator, rather than unique from the maker. */
  local: boolean;
};

export function addressBits(hex: string): AddressBits {
  const firstOctet = parseInt(hex.slice(0, 2), 16);
  return { firstOctet, group: (firstOctet & 0x01) !== 0, local: (firstOctet & 0x02) !== 0 };
}

/** Well-known addresses and ranges, by their first hex digits (lowercase), with what they are. */
const SPECIAL: readonly { prefix: string; exact?: boolean; test?: (hex: string) => boolean; description: string }[] = [
  { prefix: 'ffffffffffff', exact: true, description: 'The broadcast address: every interface on the network.' },
  {
    prefix: '01005e',
    test: (hex) => hex.length > 6 && parseInt(hex[6], 16) < 8,
    description: 'An IPv4 multicast address (01-00-5E-00-00-00 to 01-00-5E-7F-FF-FF, RFC 1112).',
  },
  { prefix: '3333', description: 'An IPv6 multicast address (33-33-xx-xx-xx-xx, RFC 2464).' },
  {
    prefix: '0180c200000',
    description: 'Reserved for IEEE 802.1 bridge protocols such as spanning tree and LLDP (01-80-C2-00-00-00 to 0F).',
  },
  { prefix: '00005e0053', description: 'Set aside for documentation (00-00-5E-00-53-00 to FF, RFC 7042).' },
];

function specialMeaning(hex: string): string | undefined {
  for (const special of SPECIAL) {
    if (special.exact ? hex !== special.prefix : !hex.startsWith(special.prefix)) continue;
    if (special.test && !special.test(hex)) continue;
    return special.description;
  }
  return undefined;
}

export type Vendor =
  /** The longest match first, then the MA-L block it lies in. */
  | { kind: 'found'; assignments: Assignment[] }
  /** Locally administered: there is no maker to look up. */
  | { kind: 'local' }
  /** In a block the IEEE divides, and more digits are needed to tell which part. */
  | { kind: 'more-digits'; block: Assignment; digits: number }
  /** Not in any registry, or in a divided block but in none of its MA-M or MA-S parts. */
  | { kind: 'not-found'; block?: Assignment };

export type MacLookup =
  | { kind: 'empty' }
  | { kind: 'invalid'; error: string }
  /** Valid so far, but fewer than three octets. */
  | { kind: 'short'; hex: string }
  | {
      kind: 'ok';
      /** The hex digits in lowercase: 6 to 16 of them. */
      hex: string;
      /** A whole MAC address (12 digits) or EUI-64 (16). */
      complete: boolean;
      bits: AddressBits;
      /** What a well-known address or range is for. */
      special?: string;
      vendor: Vendor;
    };

export const MAC_EXAMPLE = '00:00:5e:00:53:01';

/**
 * Reads a MAC address or its first octets and looks up the vendor. The table is only read if a lookup is needed: a
 * locally administered address needs none. For a group address, the I/G bit is cleared to find the block it
 * belongs to.
 */
export function lookupMac(text: string, table: () => VendorTable): MacLookup {
  const hex = parseMacDigits(text);
  if (hex === '') return { kind: 'empty' };
  if (hex === null) {
    return {
      kind: 'invalid',
      error: `Not a MAC address. Use pairs of hex digits, such as ${MAC_EXAMPLE}, 0000.5e00.5301 or 00005e005301.`,
    };
  }
  if (hex.length < MIN_DIGITS) return { kind: 'short', hex };

  const complete = hex.length === 12 || hex.length === 16;
  const bits = addressBits(hex);
  const special = specialMeaning(hex);
  return { kind: 'ok', hex, complete, bits, special, vendor: findVendor(hex, bits, table) };
}

function findVendor(hex: string, bits: AddressBits, table: () => VendorTable): Vendor {
  if (bits.local) return { kind: 'local' };
  const unicast = (bits.firstOctet & 0xfe).toString(16).padStart(2, '0') + hex.slice(2);
  const assignments = findAssignments(table(), unicast);
  const block = assignments.find((assignment) => assignment.registry === 'MA-L');
  if (assignments.length === 0 || !block) return { kind: 'not-found' };
  if (assignments.length > 1 || !block.organizations.includes(REGISTRATION_AUTHORITY)) {
    return { kind: 'found', assignments };
  }
  // A divided block: an MA-M or MA-S assignment may still match once more digits are typed.
  if (hex.length < 9) return { kind: 'more-digits', block, digits: hex.length < 7 ? 7 : 9 };
  return { kind: 'not-found', block };
}

/** The address written in each style, for a whole address; the digits so far in the IEEE's style otherwise. */
export function addressForms(hex: string, complete: boolean): { label: string; value: string }[] {
  if (!complete) return [{ label: 'Prefix', value: formatMacDigits(hex, '-', true) }];
  return [
    { label: 'Colons', value: formatMacDigits(hex, ':') },
    { label: 'Hyphens', value: formatMacDigits(hex, '-', true) },
    { label: 'Dots', value: formatMacDigits(hex, '.') },
    { label: 'Plain', value: formatMacDigits(hex, '') },
  ];
}

/** The first octet in binary, with the two low bits apart: `0000 00|10`. */
export function formatFirstOctet(octet: number): string {
  const bits = octet.toString(2).padStart(8, '0');
  return `${bits.slice(0, 4)} ${bits.slice(4, 6)}|${bits.slice(6)}`;
}
