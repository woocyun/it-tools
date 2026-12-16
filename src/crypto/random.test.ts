import { MAX_RANDOM_BOUND, randomBelow, type RandomBytes } from './random';

const zeros: RandomBytes = (count) => new Uint8Array(count);
const ones: RandomBytes = (count) => new Uint8Array(count).fill(0xff);

/** A source that returns every 16-bit number once, in order, two bytes at a time, then starts again. */
function counting(): RandomBytes {
  let next = 0;
  return (count) => {
    const bytes = new Uint8Array(count);
    for (let index = 0; index < count; index += 2) {
      bytes[index] = next >> 8;
      if (index + 1 < count) bytes[index + 1] = next & 0xff;
      next = (next + 1) % 65536;
    }
    return bytes;
  };
}

/** A source that hands out the given bytes in turn and records how many each call asked for. */
function fixed(...rounds: number[][]): RandomBytes & { sizes: number[] } {
  const sizes: number[] = [];
  const source = (count: number) => {
    sizes.push(count);
    return Uint8Array.from(rounds.shift() ?? []);
  };
  return Object.assign(source, { sizes });
}

describe('randomBelow', () => {
  it('maps two bytes, high byte first, to a number below the bound', () => {
    expect(randomBelow(1000, () => Uint8Array.of(0x01, 0x02))).toBe(258);
    expect(randomBelow(256, () => Uint8Array.of(0x01, 0x02))).toBe(2);
    expect(randomBelow(65536, ones)).toBe(65535);
    expect(randomBelow(1, ones)).toBe(0);
  });

  it('throws away numbers that would favor the low results', () => {
    // 65536 = 3 * 21845 + 1, so 65535 is the one number thrown away for a bound of 3.
    let call = 0;
    const source: RandomBytes = () => (call++ === 0 ? Uint8Array.of(0xff, 0xff) : Uint8Array.of(0x00, 0x05));
    expect(randomBelow(3, source)).toBe(2);
    expect(call).toBe(2);
  });

  it('gives every result exactly equally often over every 16-bit number', () => {
    for (const bound of [3, 7, 1000, 48128]) {
      const source = counting();
      const usable = 65536 - (65536 % bound);
      const counts = new Map<number, number>();
      for (let draw = 0; draw < usable; draw++) {
        const value = randomBelow(bound, source);
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
      expect(counts.size).toBe(bound);
      for (const count of counts.values()) expect(count).toBe(usable / bound);
    }
  });

  it('takes two bytes up to 65536 and one more for each factor of 256 above it', () => {
    const cases: [number, number][] = [
      [2, 2],
      [65536, 2],
      [65537, 3],
      [2 ** 24, 3],
      [2 ** 24 + 1, 4],
      [2_000_001_000_000, 6],
      [MAX_RANDOM_BOUND, 6],
    ];
    for (const [bound, size] of cases) {
      const source = fixed([...new Array<number>(size).fill(0)]);
      expect(randomBelow(bound, source)).toBe(0);
      expect(source.sizes).toEqual([size]);
    }
  });

  it('reads more than two bytes high byte first and reaches the top of a large bound', () => {
    expect(randomBelow(2 ** 24, () => Uint8Array.of(0x01, 0x02, 0x03))).toBe(0x010203);
    expect(randomBelow(MAX_RANDOM_BOUND, ones)).toBe(MAX_RANDOM_BOUND - 1);
    expect(randomBelow(2 ** 40, () => Uint8Array.of(0x12, 0x34, 0x56, 0x78, 0x9a))).toBe(0x123456789a);
  });

  it('throws away the top of a large span too', () => {
    // 2^24 = 3 * 5592405 + 1, so 0xffffff is thrown away for a bound of 5592405 * 3 = 16777215.
    const source = fixed([0xff, 0xff, 0xff], [0x00, 0x00, 0x07]);
    expect(randomBelow(16777215, source)).toBe(7);
    expect(source.sizes).toEqual([3, 3]);
  });

  it('gives up on a random source that never returns a usable number', () => {
    expect(() => randomBelow(3, ones)).toThrow('no usable bytes');
    expect(() => randomBelow(16777215, ones)).toThrow('no usable bytes');
  });

  it('rejects a source that returns the wrong number of bytes', () => {
    expect(() => randomBelow(100_000, () => Uint8Array.of(1, 2))).toThrow('Expected 3 random bytes, got 2');
  });

  it('rejects a bound it cannot draw from', () => {
    for (const bound of [0, -1, 1.5, NaN, Infinity, MAX_RANDOM_BOUND + 1]) {
      expect(() => randomBelow(bound, zeros)).toThrow('Invalid bound');
    }
  });
});
