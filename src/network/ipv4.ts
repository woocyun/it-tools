/** Number of IPv4 addresses: 2^32. */
export const IPV4_SIZE = 2 ** 32;

/** The largest IPv4 address as a number, 255.255.255.255. */
export const MAX_IPV4 = IPV4_SIZE - 1;

/** Parses dotted decimal into an unsigned 32-bit number, or `null` if it is not an IPv4 address. */
export function parseIpv4(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    // Leading zeros are rejected: some systems read them as octal.
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

/** The four octets of an address, most significant first. */
export function ipv4Octets(value: number): [number, number, number, number] {
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256) as [number, number, number, number];
}

/** Writes an unsigned 32-bit number as dotted decimal. */
export function formatIpv4(value: number): string {
  return ipv4Octets(value).join('.');
}
