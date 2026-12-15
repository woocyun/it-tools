import type { RandomBytes } from '@/crypto/random';
import { isLocallyAdministeredMac, isMulticastMac, parseMac, parseMacPrefix } from '@/network/mac';

/** The number of bytes in a MAC address (EUI-48). */
export const MAC_BYTES = 6;

export const MAX_QUANTITY = 100;

/** What the prefix field holds: nothing, a prefix to keep, or text that is not a prefix. */
export type PrefixInput =
  | { kind: 'none' }
  | { kind: 'prefix'; bytes: Uint8Array; multicast: boolean; local: boolean }
  | { kind: 'invalid'; error: string };

/** Reads the prefix field. Empty text means no prefix. */
export function readPrefix(text: string): PrefixInput {
  if (text.trim() === '') return { kind: 'none' };
  const bytes = parseMacPrefix(text);
  if (bytes) return { kind: 'prefix', bytes, multicast: isMulticastMac(bytes), local: isLocallyAdministeredMac(bytes) };
  if (parseMac(text)?.length === MAC_BYTES) {
    return { kind: 'invalid', error: 'That is a whole address. A prefix has 1 to 5 bytes, so some are left to randomize.' };
  }
  return { kind: 'invalid', error: 'Not a prefix. Use 1 to 5 pairs of hex digits, such as 00:00:5E.' };
}

/**
 * Generates one MAC address. With no prefix, the address is random apart from the first byte's two low bits: the
 * locally administered bit (0x02) is set and the multicast bit (0x01) is cleared. With a prefix, its bytes are kept
 * as given and only the rest are random.
 */
export function generateMac(prefix: Uint8Array | null, randomBytes: RandomBytes): Uint8Array {
  const length = prefix?.length ?? 0;
  if (length >= MAC_BYTES) throw new Error(`Expected a prefix of at most ${MAC_BYTES - 1} bytes, got ${length}`);
  const random = randomBytes(MAC_BYTES - length);
  if (random.length !== MAC_BYTES - length) {
    throw new Error(`Expected ${MAC_BYTES - length} random bytes, got ${random.length}`);
  }
  const mac = new Uint8Array(MAC_BYTES);
  if (prefix) mac.set(prefix);
  mac.set(random, length);
  if (!prefix) mac[0] = (mac[0] & 0xfc) | 0x02;
  return mac;
}

/**
 * Generates up to `count` different MAC addresses. A long prefix leaves few addresses to choose from, so drawing
 * stops after a bounded number of tries and the list can come back shorter than asked only if the random source
 * keeps repeating itself.
 */
export function generateMacs(count: number, prefix: Uint8Array | null, randomBytes: RandomBytes): Uint8Array[] {
  const seen = new Set<string>();
  const macs: Uint8Array[] = [];
  for (let tries = 0; macs.length < count && tries < count * 100; tries++) {
    const mac = generateMac(prefix, randomBytes);
    const key = mac.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    macs.push(mac);
  }
  return macs;
}
