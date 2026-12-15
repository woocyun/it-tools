/** Number of bytes in an IPv6 address. */
export const IPV6_BYTES = 16;

/** Reads an IPv4 address in dotted decimal, as it may end an IPv6 address. */
function parseDottedQuad(text: string): number[] | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  const bytes: number[] = [];
  for (const part of parts) {
    // Leading zeros are rejected: some systems read them as octal.
    if (!/^(0|[1-9][0-9]{0,2})$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    bytes.push(value);
  }
  return bytes;
}

/** Reads colon-separated groups of 1 to 4 hex digits, the last of which may be an IPv4 address. */
function parseGroups(text: string, allowIpv4: boolean): number[] | null {
  if (text === '') return [];
  const parts = text.split(':');
  const groups: number[] = [];
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (allowIpv4 && index === parts.length - 1 && part.includes('.')) {
      const bytes = parseDottedQuad(part);
      if (!bytes) return null;
      groups.push((bytes[0] << 8) | bytes[1], (bytes[2] << 8) | bytes[3]);
    } else {
      if (!/^[0-9a-f]{1,4}$/i.test(part)) return null;
      groups.push(parseInt(part, 16));
    }
  }
  return groups;
}

/**
 * Parses an IPv6 address in any of the text forms of RFC 4291 section 2.2: full, with leading zeros dropped, with
 * `::` standing for one or more zero groups, and with an IPv4 address in the last 32 bits. Hex digits may be in
 * either case. Returns the 16 bytes, or `null` if the text is not an IPv6 address. Surrounding spaces, a prefix
 * length and a zone index (`%en0`) are not accepted; strip them first.
 */
export function parseIpv6(text: string): Uint8Array | null {
  const halves = text.split('::');
  if (halves.length > 2) return null;

  let groups: number[];
  if (halves.length === 2) {
    const head = parseGroups(halves[0], false);
    const tail = parseGroups(halves[1], true);
    if (!head || !tail) return null;
    // `::` stands for at least one group of zeros.
    const missing = 8 - head.length - tail.length;
    if (missing < 1) return null;
    groups = [...head, ...new Array<number>(missing).fill(0), ...tail];
  } else {
    const all = parseGroups(text, true);
    if (!all || all.length !== 8) return null;
    groups = all;
  }

  const bytes = new Uint8Array(IPV6_BYTES);
  groups.forEach((group, index) => {
    bytes[index * 2] = group >> 8;
    bytes[index * 2 + 1] = group & 0xff;
  });
  return bytes;
}

/** The eight 16-bit groups of an address. */
export function ipv6Groups(bytes: Uint8Array): number[] {
  if (bytes.length !== IPV6_BYTES) throw new Error(`Expected ${IPV6_BYTES} bytes, got ${bytes.length}`);
  return Array.from({ length: 8 }, (_, index) => (bytes[index * 2] << 8) | bytes[index * 2 + 1]);
}

/** True for `::ffff:0:0/96`, the IPv4-mapped addresses, which RFC 5952 section 5 writes with a dotted IPv4 tail. */
function isIpv4Mapped(groups: number[]): boolean {
  return groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
}

/**
 * Writes an address in the canonical text form of RFC 5952: lowercase hex, no leading zeros in a group, and the
 * longest run of two or more zero groups shortened to `::` (the first such run when two are equally long). A single
 * zero group is written as `0`. IPv4-mapped addresses end in dotted decimal, as section 5 recommends.
 */
export function formatIpv6(bytes: Uint8Array): string {
  const groups = ipv6Groups(bytes);
  const mapped = isIpv4Mapped(groups);
  const hexCount = mapped ? 6 : 8;

  // Find the longest run of zero groups among the hex groups.
  let bestStart = -1;
  let bestLength = 0;
  for (let start = 0; start < hexCount; ) {
    if (groups[start] !== 0) {
      start++;
      continue;
    }
    let end = start;
    while (end < hexCount && groups[end] === 0) end++;
    if (end - start > bestLength) {
      bestStart = start;
      bestLength = end - start;
    }
    start = end;
  }

  const hex = groups.slice(0, hexCount).map((group) => group.toString(16));
  const tail = mapped ? [`${bytes[12]}.${bytes[13]}.${bytes[14]}.${bytes[15]}`] : [];
  if (bestLength < 2) return [...hex, ...tail].join(':');

  const before = hex.slice(0, bestStart).join(':');
  const after = [...hex.slice(bestStart + bestLength), ...tail].join(':');
  return `${before}::${after}`;
}

/** An address with an optional prefix length, as in `2001:db8::/32`. */
export type Ipv6Prefix = { bytes: Uint8Array; prefix: number | null };

/**
 * Parses an address with an optional `/length` from 0 to 128. Spaces around the text are ignored. Returns `null` if
 * the address or the length is not valid.
 */
export function parseIpv6WithPrefix(text: string): Ipv6Prefix | null {
  const trimmed = text.trim();
  const slash = trimmed.indexOf('/');
  const address = slash === -1 ? trimmed : trimmed.slice(0, slash);
  const bytes = parseIpv6(address);
  if (!bytes) return null;
  if (slash === -1) return { bytes, prefix: null };
  const length = trimmed.slice(slash + 1);
  if (!/^(0|[1-9][0-9]{0,2})$/.test(length)) return null;
  const prefix = Number(length);
  if (prefix > 128) return null;
  return { bytes, prefix };
}

/** A copy of `bytes` with every bit after the first `prefix` bits set to zero. */
export function maskIpv6(bytes: Uint8Array, prefix: number): Uint8Array {
  const masked = new Uint8Array(IPV6_BYTES);
  for (let index = 0; index < IPV6_BYTES; index++) {
    const bits = Math.max(0, Math.min(8, prefix - index * 8));
    masked[index] = bytes[index] & ((0xff00 >> bits) & 0xff);
  }
  return masked;
}

/** True when the first `prefix` bits of `bytes` match those of `network`. */
export function inIpv6Prefix(bytes: Uint8Array, network: Uint8Array, prefix: number): boolean {
  const left = maskIpv6(bytes, prefix);
  const right = maskIpv6(network, prefix);
  return left.every((byte, index) => byte === right[index]);
}
