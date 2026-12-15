/**
 * Parses a 48-bit MAC address (EUI-48) or a 64-bit EUI-64. Accepts pairs of hex digits separated by colons or
 * hyphens (`00:00:5e:00:53:01`), groups of four separated by dots (`0000.5e00.5301`) and plain hex digits, in
 * either case. Spaces around the text are ignored. Returns the 6 or 8 bytes, or `null`.
 */
export function parseMac(text: string): Uint8Array | null {
  const trimmed = text.trim();
  let hex: string;
  if (/^[0-9a-f]{2}([:-][0-9a-f]{2}){5}(([:-][0-9a-f]{2}){2})?$/i.test(trimmed)) {
    // One separator throughout.
    if (trimmed.includes(':') && trimmed.includes('-')) return null;
    hex = trimmed.replace(/[:-]/g, '');
  } else if (/^[0-9a-f]{4}(\.[0-9a-f]{4}){2,3}$/i.test(trimmed)) {
    hex = trimmed.replace(/\./g, '');
  } else if (/^([0-9a-f]{12}|[0-9a-f]{16})$/i.test(trimmed)) {
    hex = trimmed;
  } else {
    return null;
  }
  return Uint8Array.from({ length: hex.length / 2 }, (_, index) => parseInt(hex.slice(index * 2, index * 2 + 2), 16));
}

/**
 * The modified EUI-64 interface identifier of RFC 4291 appendix A: a MAC address has `ff:fe` inserted in its middle,
 * and the universal/local bit (0x02 of the first byte) is inverted. An EUI-64 has only that bit inverted.
 */
export function modifiedEui64(mac: Uint8Array): Uint8Array {
  let eui64: Uint8Array;
  if (mac.length === 6) {
    eui64 = Uint8Array.of(mac[0], mac[1], mac[2], 0xff, 0xfe, mac[3], mac[4], mac[5]);
  } else if (mac.length === 8) {
    eui64 = Uint8Array.from(mac);
  } else {
    throw new Error(`Expected 6 or 8 bytes, got ${mac.length}`);
  }
  eui64[0] ^= 0x02;
  return eui64;
}
