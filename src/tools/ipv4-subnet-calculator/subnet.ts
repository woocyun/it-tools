export type Subnet = {
  /** The address as entered, in dotted decimal. */
  address: string;
  /** Number of leading network bits, 0 to 32. */
  prefix: number;
  /** `network/prefix`. */
  cidr: string;
  network: string;
  netmask: string;
  /** Inverse of the netmask. */
  wildcard: string;
  /** `null` for /31 and /32, which have no broadcast address. */
  broadcast: string | null;
  firstHost: string;
  lastHost: string;
  usableHosts: number;
  totalAddresses: number;
};

export type SubnetResult = { ok: true; subnet: Subnet } | { ok: false; error: string };

const UINT32 = 2 ** 32;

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

export function formatIpv4(value: number): string {
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join('.');
}

function maskForPrefix(prefix: number): number {
  return UINT32 - 2 ** (32 - prefix);
}

/** Prefix length for a dotted-decimal netmask, or `null` if its one bits are not contiguous. */
export function prefixForMask(mask: number): number | null {
  for (let prefix = 0; prefix <= 32; prefix++) {
    if (maskForPrefix(prefix) === mask) return prefix;
  }
  return null;
}

/**
 * Works out the subnet that contains an address.
 *
 * Accepts CIDR notation (`192.0.2.10/26`) or an address followed by a
 * dotted-decimal netmask (`192.0.2.10 255.255.255.192`, or with a slash).
 *
 * A /31 is treated as a point-to-point link whose two addresses are both
 * usable (RFC 3021), and a /32 as a single host; neither has a broadcast
 * address.
 */
export function calculateSubnet(input: string): SubnetResult {
  const text = input.trim();
  if (text === '') {
    return { ok: false, error: 'Enter an address and prefix, such as 192.0.2.10/26.' };
  }

  const match = /^(\S+?)(?:\s*\/\s*|\s+)(\S+)$/.exec(text);
  if (!match) {
    return parseIpv4(text) === null
      ? { ok: false, error: 'That is not an IPv4 address.' }
      : { ok: false, error: 'Add a prefix length, such as /24, or a netmask.' };
  }

  const address = parseIpv4(match[1]);
  if (address === null) {
    return { ok: false, error: 'That is not an IPv4 address.' };
  }

  let prefix: number;
  if (/^\d{1,2}$/.test(match[2])) {
    prefix = Number(match[2]);
    if (prefix > 32) {
      return { ok: false, error: 'The prefix length must be between 0 and 32.' };
    }
  } else {
    const mask = parseIpv4(match[2]);
    const fromMask = mask === null ? null : prefixForMask(mask);
    if (fromMask === null) {
      return { ok: false, error: 'Use a prefix length from 0 to 32, or a valid netmask.' };
    }
    prefix = fromMask;
  }

  const netmask = maskForPrefix(prefix);
  const totalAddresses = 2 ** (32 - prefix);
  const network = address - (address % totalAddresses);
  const last = network + totalAddresses - 1;

  let firstHost = network + 1;
  let lastHost = last - 1;
  let usableHosts = totalAddresses - 2;
  let broadcast: number | null = last;
  if (prefix === 32) {
    firstHost = lastHost = network;
    usableHosts = 1;
    broadcast = null;
  } else if (prefix === 31) {
    firstHost = network;
    lastHost = last;
    usableHosts = 2;
    broadcast = null;
  }

  return {
    ok: true,
    subnet: {
      address: formatIpv4(address),
      prefix,
      cidr: `${formatIpv4(network)}/${prefix}`,
      network: formatIpv4(network),
      netmask: formatIpv4(netmask),
      wildcard: formatIpv4(UINT32 - 1 - netmask),
      broadcast: broadcast === null ? null : formatIpv4(broadcast),
      firstHost: formatIpv4(firstHost),
      lastHost: formatIpv4(lastHost),
      usableHosts,
      totalAddresses,
    },
  };
}
