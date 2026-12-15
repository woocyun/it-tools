import type { DigestBytes } from '@/crypto/hmac';
import type { RandomBytes } from '@/crypto/random';
import { bytesToHex } from '@/encoding/utf8';
import { formatIpv6, inIpv6Prefix, IPV6_BYTES, parseIpv6, parseIpv6WithPrefix } from '@/network/ipv6';
import { modifiedEui64 } from '@/network/mac';

/** Bytes in a Global ID: 40 bits. */
export const GLOBAL_ID_BYTES = 5;

/** Number of /64 subnets in a /48: the 16-bit subnet ID. */
export const SUBNET_COUNT = 65536;

/** A ULA /48 prefix and the subnets in it. */
export type UlaPrefix = {
  /** The 40-bit Global ID as 10 hex digits. */
  globalId: string;
  /** `fdxx:xxxx:xxxx::/48`. */
  prefix: string;
  /** Subnet 0: `fdxx:xxxx:xxxx::/64`. */
  firstSubnet: string;
  /** Subnet ffff: `fdxx:xxxx:xxxx:ffff::/64`. */
  lastSubnet: string;
};

/** The address with `fd`, then the Global ID, then a subnet ID and zeros. */
function ulaBytes(globalId: Uint8Array, subnet: number): Uint8Array {
  const bytes = new Uint8Array(IPV6_BYTES);
  bytes[0] = 0xfd;
  bytes.set(globalId, 1);
  bytes[6] = subnet >> 8;
  bytes[7] = subnet & 0xff;
  return bytes;
}

/** The /48 prefix with the L bit set (`fd00::/8`) for a 40-bit Global ID. */
export function ulaPrefix(globalId: Uint8Array): UlaPrefix {
  if (globalId.length !== GLOBAL_ID_BYTES) {
    throw new Error(`Expected ${GLOBAL_ID_BYTES} bytes, got ${globalId.length}`);
  }
  return {
    globalId: bytesToHex(globalId, ''),
    prefix: `${formatIpv6(ulaBytes(globalId, 0))}/48`,
    firstSubnet: `${formatIpv6(ulaBytes(globalId, 0))}/64`,
    lastSubnet: `${formatIpv6(ulaBytes(globalId, SUBNET_COUNT - 1))}/64`,
  };
}

/** A Global ID taken straight from a secure random source. */
export function randomGlobalId(randomBytes: RandomBytes): Uint8Array {
  const bytes = randomBytes(GLOBAL_ID_BYTES);
  if (bytes.length !== GLOBAL_ID_BYTES) throw new Error(`Random source returned ${bytes.length} bytes`);
  return bytes;
}

/** Seconds between the NTP epoch (1900-01-01) and the Unix epoch (1970-01-01). */
const NTP_UNIX_OFFSET = 2208988800;

/**
 * The 64-bit NTP timestamp format of RFC 5905: whole seconds since 1900 in the first 32 bits, and the fraction of a
 * second in the last 32. Seconds wrap at 2^32, as NTP eras do (the first wraps in 2036).
 */
export function ntpTimestamp(unixMs: number): Uint8Array {
  const wholeMs = Math.floor(unixMs);
  const seconds = Math.floor(wholeMs / 1000);
  const ms = wholeMs - seconds * 1000;
  const ntpSeconds = (((seconds + NTP_UNIX_OFFSET) % 2 ** 32) + 2 ** 32) % 2 ** 32;
  const fraction = Math.floor((ms / 1000) * 2 ** 32);
  const bytes = new Uint8Array(8);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, ntpSeconds);
  view.setUint32(4, fraction);
  return bytes;
}

/**
 * A Global ID made as RFC 4193 section 3.2.2 suggests: the SHA-1 digest of the time as an NTP timestamp followed by
 * an EUI-64, of which the last 40 bits are kept. `eui64` is the identifier itself (8 bytes); turn a MAC address
 * into one with `modifiedEui64`.
 */
export async function sha1GlobalId(unixMs: number, eui64: Uint8Array, digest: DigestBytes): Promise<Uint8Array> {
  if (eui64.length !== 8) throw new Error(`Expected an 8-byte EUI-64, got ${eui64.length} bytes`);
  const key = new Uint8Array(16);
  key.set(ntpTimestamp(unixMs));
  key.set(eui64, 8);
  const hash = await digest('SHA-1', key);
  if (hash.length !== 20) throw new Error(`SHA-1 returned ${hash.length} bytes`);
  return hash.slice(20 - GLOBAL_ID_BYTES);
}

/**
 * The EUI-64 for the SHA-1 method: the modified EUI-64 of a MAC address when one is given, or else 64 random bits,
 * which stand in for a hardware identifier the app does not read.
 */
export function eui64ForHash(mac: Uint8Array | null, randomBytes: RandomBytes): Uint8Array {
  return mac ? modifiedEui64(mac) : randomBytes(8);
}

// What an address entered for checking turns out to be.

export type UlaCheck =
  | {
      kind: 'ula';
      /** The /48 the address is in. */
      prefix: UlaPrefix;
      /** The 16-bit subnet ID as 4 hex digits. */
      subnetId: string;
      /** The /64 the address is in. */
      subnet: string;
      /** The last 64 bits as an address-style suffix, as in `::1`, or `null` when they are all zero. */
      interfaceId: string | null;
      /** Problems worth pointing out. */
      warnings: string[];
    }
  /** `address` is in canonical form, with the prefix length if one was entered. */
  | { kind: 'reserved'; address: string }
  | { kind: 'other'; address: string; description: string }
  | { kind: 'invalid'; error: string };

const NOT_ULA: readonly { network: string; prefix: number; description: string }[] = [
  { network: '::', prefix: 128, description: 'the unspecified address' },
  { network: '::1', prefix: 128, description: 'the loopback address' },
  { network: '::ffff:0:0', prefix: 96, description: 'an IPv4-mapped address' },
  { network: 'fe80::', prefix: 10, description: 'a link-local address (fe80::/10)' },
  { network: 'ff00::', prefix: 8, description: 'a multicast address (ff00::/8)' },
  { network: '2001:db8::', prefix: 32, description: 'a documentation address (2001:db8::/32)' },
  { network: '2000::', prefix: 3, description: 'a global unicast address (2000::/3)' },
];

function describeOther(bytes: Uint8Array): string {
  const match = NOT_ULA.find((range) => inIpv6Prefix(bytes, parseIpv6(range.network)!, range.prefix));
  return match ? match.description : 'not in any of the common unicast ranges';
}

/** Reads an address or prefix and says whether it is a Unique Local Address, and if so, which parts are which. */
export function checkUla(text: string): UlaCheck {
  if (text.trim() === '') return { kind: 'invalid', error: 'Enter an IPv6 address or prefix.' };
  const parsed = parseIpv6WithPrefix(text);
  if (!parsed) {
    return {
      kind: 'invalid',
      error: 'Not an IPv6 address. Use hex groups separated by colons, such as fd12:3456:789a::1 or fd12:3456:789a::/48.',
    };
  }
  const { bytes, prefix } = parsed;
  const address = prefix === null ? formatIpv6(bytes) : `${formatIpv6(bytes)}/${prefix}`;

  if (bytes[0] === 0xfc) return { kind: 'reserved', address };
  if (bytes[0] !== 0xfd) return { kind: 'other', address, description: describeOther(bytes) };

  const globalId = bytes.slice(1, 6);
  const subnetBytes = bytes.slice(0, IPV6_BYTES);
  subnetBytes.fill(0, 8);
  const interfaceBytes = new Uint8Array(IPV6_BYTES);
  interfaceBytes.set(bytes.slice(8), 8);
  const hasInterface = interfaceBytes.some((byte) => byte !== 0);

  const warnings: string[] = [];
  if (globalId.every((byte) => byte === 0)) {
    warnings.push('The Global ID is all zeros, so it was not chosen at random and may clash with other networks.');
  }
  if (prefix !== null && prefix < 48) {
    warnings.push(`A /${prefix} is wider than one ULA /48; the parts shown are those of the address as written.`);
  }

  return {
    kind: 'ula',
    prefix: ulaPrefix(globalId),
    subnetId: bytesToHex(bytes.slice(6, 8), ''),
    subnet: `${formatIpv6(subnetBytes)}/64`,
    interfaceId: hasInterface ? formatIpv6(interfaceBytes) : null,
    warnings,
  };
}
