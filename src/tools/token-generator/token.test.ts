import type { RandomBytes } from '@/crypto/random';

import { buildAlphabet, CHARACTER_SETS, entropyBits, generateToken } from './token';

const none = { uppercase: false, lowercase: false, digits: false, symbols: false };

/** A source that hands out the given bytes in order, then repeats them. */
function sequence(...values: number[]): RandomBytes {
  let next = 0;
  return (count) => Uint8Array.from({ length: count }, () => values[next++ % values.length]);
}

/** A small seeded generator, good enough to check the spread of characters. */
function seeded(seed: number): RandomBytes {
  let state = seed;
  return (count) =>
    Uint8Array.from({ length: count }, () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state >>> 24;
    });
}

describe('CHARACTER_SETS', () => {
  it('covers every printable ASCII character except the space, once each', () => {
    const all = CHARACTER_SETS.map((set) => set.characters).join('');
    const printable = Array.from({ length: 94 }, (_, index) => String.fromCharCode(0x21 + index));
    expect([...all].sort()).toEqual(printable);
  });
});

describe('buildAlphabet', () => {
  it('joins the chosen sets in listing order', () => {
    expect(buildAlphabet({ ...none, digits: true })).toBe('0123456789');
    expect(buildAlphabet({ ...none, digits: true, uppercase: true })).toBe(
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
    );
  });

  it('has 94 characters with every set on and none with every set off', () => {
    expect(buildAlphabet({ uppercase: true, lowercase: true, digits: true, symbols: true })).toHaveLength(94);
    expect(buildAlphabet(none)).toBe('');
  });
});

describe('generateToken', () => {
  it('maps each byte to a character of the alphabet', () => {
    expect(generateToken('abcd', 6, sequence(0, 1, 2, 3, 4, 5))).toBe('abcdab');
  });

  it('returns exactly the length asked for', () => {
    for (const length of [0, 1, 32, 256]) {
      expect(generateToken('0123456789', length, seeded(length))).toHaveLength(length);
    }
  });

  it('uses only characters from the alphabet', () => {
    expect(generateToken('xyz', 200, seeded(7))).toMatch(/^[xyz]{200}$/);
  });

  it('throws away bytes that would favor the start of the alphabet', () => {
    // With 10 characters, bytes 250 to 255 are left out: 250 would otherwise
    // give "0" a 26 in 256 chance against 25 in 256 for "6" to "9".
    expect(generateToken('0123456789', 3, sequence(250, 255, 249, 7, 251, 12))).toBe('972');
  });

  it('uses every byte when the alphabet size divides 256', () => {
    expect(generateToken('0123456789abcdef', 2, sequence(255, 16))).toBe('f0');
  });

  it('draws every character about equally often', () => {
    const alphabet = buildAlphabet({ uppercase: true, lowercase: true, digits: true, symbols: false });
    const token = generateToken(alphabet, 62_000, seeded(42));
    const counts = new Map<string, number>();
    for (const character of token) counts.set(character, (counts.get(character) ?? 0) + 1);
    expect(counts.size).toBe(62);
    // Each character is expected 1,000 times, with a standard deviation near 31.
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(800);
      expect(count).toBeLessThan(1200);
    }
  });

  it('gives up on a random source that never returns a usable byte', () => {
    expect(() => generateToken('0123456789', 4, sequence(255))).toThrow('no usable bytes');
  });

  it('rejects an empty or oversized alphabet and a bad length', () => {
    expect(() => generateToken('', 4, seeded(1))).toThrow('empty');
    expect(() => generateToken('a'.repeat(257), 4, seeded(1))).toThrow('257 characters');
    expect(() => generateToken('abc', -1, seeded(1))).toThrow('Invalid length');
    expect(() => generateToken('abc', 1.5, seeded(1))).toThrow('Invalid length');
  });
});

describe('entropyBits', () => {
  it('is the length times the bits per character, rounded down', () => {
    expect(entropyBits(16, 32)).toBe(128);
    expect(entropyBits(62, 32)).toBe(190);
    expect(entropyBits(94, 20)).toBe(131);
  });

  it('is zero when there is no choice to make', () => {
    expect(entropyBits(1, 32)).toBe(0);
    expect(entropyBits(0, 32)).toBe(0);
    expect(entropyBits(62, 0)).toBe(0);
  });
});
