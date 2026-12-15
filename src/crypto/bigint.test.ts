import {
  bigIntToBytes,
  bitLength,
  bytesToBigInt,
  gcd,
  mod,
  modInverse,
  modPow,
  randomBetween,
  randomBits,
} from './bigint';
import type { RandomBytes } from './random';

/** Plain square-and-multiply, to check the windowed `modPow` against. */
function slowModPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n;
  let b = mod(base, modulus);
  for (let e = exponent; e > 0n; e >>= 1n) {
    if (e & 1n) result = (result * b) % modulus;
    b = (b * b) % modulus;
  }
  return result % modulus;
}

/** Bytes counting up from `start`, wrapping at 256. */
function counting(start = 0): RandomBytes {
  let next = start;
  return (count) => Uint8Array.from({ length: count }, () => next++ & 0xff);
}

describe('bytesToBigInt and bigIntToBytes', () => {
  it('read and write big-endian bytes', () => {
    expect(bytesToBigInt(Uint8Array.of(0x01, 0x00, 0xff))).toBe(0x0100ffn);
    expect(Array.from(bigIntToBytes(0x0100ffn))).toEqual([0x01, 0x00, 0xff]);
  });

  it('write zero as one byte, and pad to a length', () => {
    expect(Array.from(bigIntToBytes(0n))).toEqual([0]);
    expect(Array.from(bigIntToBytes(0x1234n, 4))).toEqual([0, 0, 0x12, 0x34]);
    expect(bytesToBigInt(new Uint8Array(0))).toBe(0n);
  });

  it('reject a negative number or one that does not fit', () => {
    expect(() => bigIntToBytes(-1n)).toThrow();
    expect(() => bigIntToBytes(0x10000n, 2)).toThrow();
  });

  it('round-trip a long number', () => {
    const value = (1n << 2047n) + 12345678901234567890n;
    expect(bytesToBigInt(bigIntToBytes(value))).toBe(value);
    expect(bigIntToBytes(value)).toHaveLength(256);
  });
});

describe('bitLength', () => {
  it('counts the bits of a number', () => {
    expect(bitLength(0n)).toBe(0);
    expect(bitLength(1n)).toBe(1);
    expect(bitLength(255n)).toBe(8);
    expect(bitLength(256n)).toBe(9);
    expect(bitLength(1n << 4095n)).toBe(4096);
  });
});

describe('mod', () => {
  it('is never negative', () => {
    expect(mod(-1n, 7n)).toBe(6n);
    expect(mod(-14n, 7n)).toBe(0n);
    expect(mod(15n, 7n)).toBe(1n);
  });
});

describe('modPow', () => {
  it('matches known values', () => {
    expect(modPow(4n, 13n, 497n)).toBe(445n);
    expect(modPow(2n, 0n, 7n)).toBe(1n);
    expect(modPow(0n, 5n, 7n)).toBe(0n);
    expect(modPow(-2n, 3n, 7n)).toBe(6n);
    // Fermat's little theorem for the Mersenne prime 2^127 - 1.
    const prime = (1n << 127n) - 1n;
    expect(modPow(3n, prime - 1n, prime)).toBe(1n);
  });

  it('matches plain square-and-multiply for long exponents with every bit pattern', () => {
    const modulus = (1n << 521n) - 1n;
    const exponents = [
      (1n << 300n) - 1n,
      1n << 300n,
      0xa5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5n,
      0x8000000100000000000000010000000000001n,
      123456789012345678901234567890n,
    ];
    for (const exponent of exponents) {
      expect(modPow(0x123456789abcdefn, exponent, modulus)).toBe(slowModPow(0x123456789abcdefn, exponent, modulus));
    }
  });

  it('rejects a modulus of 1 or less, or a negative exponent', () => {
    expect(() => modPow(2n, 3n, 1n)).toThrow();
    expect(() => modPow(2n, -1n, 7n)).toThrow();
  });
});

describe('gcd and modInverse', () => {
  it('finds the greatest common divisor', () => {
    expect(gcd(48n, 18n)).toBe(6n);
    expect(gcd(17n, 5n)).toBe(1n);
    expect(gcd(0n, 9n)).toBe(9n);
  });

  it('finds the inverse', () => {
    expect(modInverse(3n, 11n)).toBe(4n);
    const modulus = 3120n * 1000003n;
    const inverse = modInverse(65537n, modulus);
    expect((65537n * inverse) % modulus).toBe(1n);
    expect(inverse > 0n && inverse < modulus).toBe(true);
  });

  it('throws when there is no inverse', () => {
    expect(() => modInverse(6n, 9n)).toThrow();
  });
});

describe('randomBits', () => {
  it('drops the extra high bits of the last byte', () => {
    expect(randomBits(12, () => Uint8Array.of(0xff, 0xff))).toBe(0xfffn);
    expect(randomBits(8, () => Uint8Array.of(0xab))).toBe(0xabn);
  });

  it('rejects a source that returns too few bytes', () => {
    expect(() => randomBits(16, () => Uint8Array.of(1))).toThrow();
  });
});

describe('randomBetween', () => {
  it('stays in range and redraws values above it', () => {
    // A span of 5 needs 3 bits; bytes 0..255 masked to 3 bits give 0..7, and 5..7 are drawn again.
    const random = counting();
    const seen = new Set<bigint>();
    for (let draw = 0; draw < 50; draw++) {
      const value = randomBetween(10n, 14n, random);
      expect(value >= 10n && value <= 14n).toBe(true);
      seen.add(value);
    }
    expect(seen.size).toBe(5);
  });

  it('returns the only value of a span of one', () => {
    expect(randomBetween(7n, 7n, counting())).toBe(7n);
  });

  it('gives up on a source that never fits', () => {
    expect(() => randomBetween(0n, 4n, () => Uint8Array.of(0xff))).toThrow('no usable bytes');
  });
});
