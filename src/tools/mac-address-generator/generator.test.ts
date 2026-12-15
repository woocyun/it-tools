import type { RandomBytes } from '@/crypto/random';
import { formatMac } from '@/network/mac';

import { generateMac, generateMacs, MAX_QUANTITY, readPrefix } from './generator';

const zeros: RandomBytes = (count) => new Uint8Array(count);
const ones: RandomBytes = (count) => new Uint8Array(count).fill(0xff);
const counting: RandomBytes = (count) => Uint8Array.from({ length: count }, (_, index) => 0x11 * (index + 1));

/** A source that returns a new fill byte on each call: 0, 1, 2 and so on. */
function sequence(): RandomBytes {
  let call = 0;
  return (count) => new Uint8Array(count).fill(call++ % 256);
}

const text = (mac: Uint8Array) => formatMac(mac);

describe('generateMac without a prefix', () => {
  it('sets the locally administered bit and clears the multicast bit', () => {
    expect(text(generateMac(null, zeros))).toBe('02:00:00:00:00:00');
    expect(text(generateMac(null, ones))).toBe('fe:ff:ff:ff:ff:ff');
  });

  it('keeps every other random bit', () => {
    expect(text(generateMac(null, counting))).toBe('12:22:33:44:55:66');
  });

  it('always gives a locally administered unicast address', () => {
    for (let byte = 0; byte < 256; byte++) {
      const mac = generateMac(null, (count) => new Uint8Array(count).fill(byte));
      expect(mac[0] & 0x03).toBe(0x02);
    }
  });
});

describe('generateMac with a prefix', () => {
  it('keeps an OUI and randomizes the other three bytes', () => {
    expect(text(generateMac(Uint8Array.of(0x00, 0x00, 0x5e), counting))).toBe('00:00:5e:11:22:33');
  });

  it('keeps the prefix bits as given, multicast and universal ones included', () => {
    expect(text(generateMac(Uint8Array.of(0x01), zeros))).toBe('01:00:00:00:00:00');
    expect(text(generateMac(Uint8Array.of(0x00, 0x00, 0x5e, 0x00, 0x53), ones))).toBe('00:00:5e:00:53:ff');
  });

  it('asks the random source only for the bytes after the prefix', () => {
    const asked: number[] = [];
    generateMac(Uint8Array.of(0x02, 0x00), (count) => {
      asked.push(count);
      return new Uint8Array(count);
    });
    expect(asked).toEqual([4]);
  });

  it('rejects a whole address as a prefix', () => {
    expect(() => generateMac(new Uint8Array(6), zeros)).toThrow('at most 5 bytes');
  });

  it('rejects a random source that returns the wrong number of bytes', () => {
    expect(() => generateMac(null, () => new Uint8Array(2))).toThrow('Expected 6 random bytes');
  });
});

describe('generateMacs', () => {
  it('returns the requested number of addresses', () => {
    expect(generateMacs(5, null, sequence())).toHaveLength(5);
    expect(generateMacs(MAX_QUANTITY, null, sequence())).toHaveLength(MAX_QUANTITY);
  });

  it('never repeats an address', () => {
    // The source repeats each value twice; the repeats are dropped.
    let call = 0;
    const doubled: RandomBytes = (count) => new Uint8Array(count).fill(Math.floor(call++ / 2));
    expect(generateMacs(3, null, doubled).map(text)).toEqual([
      '02:00:00:00:00:00',
      '02:01:01:01:01:01',
      '02:02:02:02:02:02',
    ]);
  });

  it('fills a five-byte prefix with 100 different last bytes', () => {
    const macs = generateMacs(MAX_QUANTITY, Uint8Array.of(0, 0, 0x5e, 0, 0x53), sequence());
    expect(new Set(macs.map(text)).size).toBe(MAX_QUANTITY);
    expect(macs.every((mac) => text(mac).startsWith('00:00:5e:00:53:'))).toBe(true);
  });

  it('gives up rather than loop when the source keeps repeating itself', () => {
    expect(generateMacs(3, null, zeros)).toHaveLength(1);
  });
});

describe('readPrefix', () => {
  it('treats empty text as no prefix', () => {
    expect(readPrefix('')).toEqual({ kind: 'none' });
    expect(readPrefix('   ')).toEqual({ kind: 'none' });
  });

  it('reads a prefix and its bits', () => {
    const result = readPrefix('00:00:5E');
    expect(result.kind).toBe('prefix');
    if (result.kind !== 'prefix') return;
    expect(Array.from(result.bytes)).toEqual([0, 0, 0x5e]);
    expect(result.multicast).toBe(false);
    expect(result.local).toBe(false);
  });

  it('flags a prefix that sets the multicast bit', () => {
    expect(readPrefix('01:00:5e')).toMatchObject({ kind: 'prefix', multicast: true, local: false });
    expect(readPrefix('03')).toMatchObject({ kind: 'prefix', multicast: true, local: true });
  });

  it('explains that a whole address is not a prefix', () => {
    expect(readPrefix('00:00:5e:00:53:01')).toMatchObject({ kind: 'invalid', error: expect.stringContaining('whole address') });
  });

  it.each(['zz', '0:0:5e', '00:00:5e:00:53:01:02', '00 00 5e'])('rejects %j', (input) => {
    expect(readPrefix(input)).toMatchObject({ kind: 'invalid', error: expect.stringContaining('Not a prefix') });
  });
});
