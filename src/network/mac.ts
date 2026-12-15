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

/** The most hex digits in a MAC address or an EUI-64. */
const MAX_DIGITS = 16;

/**
 * Reads a MAC address, an EUI-64 or the start of one, as typed so far, and returns its hex digits in lowercase, or
 * `null` if it is not one. Takes the same forms as `parseMac`, with any of `:`, `-` or a space between pairs, plus:
 * - groups of one digit, as macOS writes them (`0:0:5e:0:53:1`). A one-digit group stands for a byte with a leading
 *   zero, except the last group of an unfinished address (fewer than 6 groups, no separator after it), which is
 *   taken as a single digit still being typed;
 * - unfinished input: fewer groups or digits, and a separator at the end.
 * The result can have an odd number of digits. An empty text gives `''`.
 */
export function parseMacPrefix(text: string): string | null {
  const trimmed = text.trim();
  if (/^[0-9a-f]{0,16}$/i.test(trimmed)) return trimmed.toLowerCase();

  const dotted = /^[0-9a-f]{4}(\.[0-9a-f]{4}){0,2}(\.[0-9a-f]{0,4})?$/i.exec(trimmed);
  if (dotted) return trimmed.replace(/\./g, '').toLowerCase();

  const separator = /[:\- ]/.exec(trimmed)?.[0];
  if (!separator) return null;
  const groups = trimmed.split(separator);
  const finished = groups[groups.length - 1] === '';
  if (finished) groups.pop();
  if (groups.length > MAX_DIGITS / 2 || !groups.every((group) => /^[0-9a-f]{1,2}$/i.test(group))) return null;
  const complete = finished || groups.length === 6 || groups.length === 8;
  return groups
    .map((group, index) => (group.length === 1 && (complete || index < groups.length - 1) ? `0${group}` : group))
    .join('')
    .toLowerCase();
}

/** How to write a MAC address: `00:00:5e:00:53:01`, `00-00-5E-00-53-01`, `0000.5e00.5301` or `00005e005301`. */
export type MacStyle = 'colons' | 'hyphens' | 'dots' | 'plain';

/**
 * Writes hex digits, such as those from `parseMacPrefix`, in a style. Colons, dots and plain hex are lowercase;
 * hyphens are uppercase, as the IEEE writes them. A last, odd digit is written on its own.
 */
export function formatMac(hex: string, style: MacStyle): string {
  const size = style === 'dots' ? 4 : 2;
  const groups = hex.match(new RegExp(`.{1,${size}}`, 'g')) ?? [];
  switch (style) {
    case 'colons':
      return groups.join(':').toLowerCase();
    case 'hyphens':
      return groups.join('-').toUpperCase();
    case 'dots':
      return groups.join('.').toLowerCase();
    case 'plain':
      return hex.toLowerCase();
  }
}
