/** Number of IPv4 addresses: 2^32. */
export const IPV4_ADDRESSES = 2 ** 32;

/**
 * Parses dotted decimal into an unsigned 32-bit number, or `null` if it is not an IPv4 address.
 *
 * Values are plain numbers from 0 to 2^32 - 1. Bitwise operators would turn the upper half of
 * the address space negative, so arithmetic is used throughout.
 */
export function parseIpv4(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    const octet = parseOctet(part);
    if (octet === null) return null;
    value = value * 256 + octet;
  }
  return value;
}

function parseOctet(part: string): number | null {
  // Leading zeros are rejected: some systems read them as octal.
  if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
  const octet = Number(part);
  return octet > 255 ? null : octet;
}

/**
 * Whether text is the start of an IPv4 address that is not finished yet, such as `192.0.` or
 * `192.0.2`. A complete address, or text that cannot become one, gives `false`.
 */
export function isPartialIpv4(text: string): boolean {
  if (text === '') return false;
  const parts = text.split('.');
  if (parts.length > 4) return false;
  const last = parts[parts.length - 1];
  if (!parts.slice(0, -1).every((part) => parseOctet(part) !== null)) return false;
  if (last !== '' && parseOctet(last) === null) return false;
  return parts.length < 4 || last === '';
}

/** The four octets of an address, most significant first. */
export function ipv4Octets(value: number): [number, number, number, number] {
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256) as [number, number, number, number];
}

export function formatIpv4(value: number): string {
  return ipv4Octets(value).join('.');
}

/** Number of addresses in a block with this prefix length. */
export function blockSize(prefix: number): number {
  return 2 ** (32 - prefix);
}

/** The netmask for a prefix length, as a number. */
export function maskForPrefix(prefix: number): number {
  return IPV4_ADDRESSES - blockSize(prefix);
}

/** Prefix length for a netmask, or `null` if its one bits are not contiguous. */
export function prefixForMask(mask: number): number | null {
  for (let prefix = 0; prefix <= 32; prefix++) {
    if (maskForPrefix(prefix) === mask) return prefix;
  }
  return null;
}

/** The first address of the block with this prefix length that contains an address. */
export function networkAddress(address: number, prefix: number): number {
  return address - (address % blockSize(prefix));
}

/** `address/prefix`, such as `192.0.2.0/24`. */
export function formatCidr(address: number, prefix: number): string {
  return `${formatIpv4(address)}/${prefix}`;
}
