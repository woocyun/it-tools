import { bitLength, gcd, mod, modInverse, modPow } from '@/crypto/bigint';
import { generatePrime, type PrimeSearchOptions } from '@/crypto/prime';

/** Key sizes offered, in bits. */
export const KEY_SIZES = [2048, 3072, 4096] as const;
export type KeySize = (typeof KEY_SIZES)[number];
export const DEFAULT_KEY_SIZE: KeySize = 2048;

/** The public exponent every current tool uses: F4, the Fermat prime 2^16 + 1. */
export const PUBLIC_EXPONENT = 65537n;

/** An RSA private key with its CRT values, as PKCS #1 (RFC 8017 appendix A.1.2) lists them. */
export type RsaPrivateKey = {
  /** The size of the modulus in bits. */
  bits: number;
  n: bigint;
  e: bigint;
  d: bigint;
  /** The larger prime. */
  p: bigint;
  q: bigint;
  /** d mod (p - 1) */
  dp: bigint;
  /** d mod (q - 1) */
  dq: bigint;
  /** The inverse of q modulo p. */
  qInv: bigint;
};

export type RsaProgress = {
  /** 1 while looking for p, 2 while looking for q. */
  prime: 1 | 2;
  /** Candidates that passed trial division and were put through Miller-Rabin, for both primes so far. */
  candidates: number;
};

export type RsaGenerateOptions = Omit<PrimeSearchOptions, 'onCandidate'> & {
  onProgress?: (progress: RsaProgress) => void;
};

/**
 * Generates an RSA key with a modulus of exactly `bits` bits and e = 65537, following FIPS 186-5 appendix A.1.3:
 * random probable primes p and q of half the size each, with gcd(p - 1, e) = 1, more than 2^(bits/2 - 100) apart,
 * and d = e^-1 mod lcm(p - 1, q - 1) above 2^(bits/2). The key is then checked by encrypting and decrypting a
 * value, the pairwise consistency test. `bits` must be even; sizes below 2048 are for tests only.
 */
export async function generateRsaKey(bits: number, options: RsaGenerateOptions): Promise<RsaPrivateKey> {
  if (!Number.isInteger(bits) || bits < 256 || bits % 2 !== 0) throw new Error(`Invalid key size: ${bits}`);
  const half = bits / 2;
  const e = PUBLIC_EXPONENT;
  // e is prime, so gcd(p - 1, e) = 1 unless p = 1 (mod e).
  const fitsExponent = (prime: bigint) => prime % e !== 1n;
  const minDistance = 1n << BigInt(half - 100 > 0 ? half - 100 : 1);
  let candidates = 0;

  for (;;) {
    let prime: 1 | 2 = 1;
    const search: PrimeSearchOptions = {
      ...options,
      onCandidate: () => {
        candidates++;
        options.onProgress?.({ prime, candidates });
      },
    };
    const first = await generatePrime(half, search, fitsExponent);
    prime = 2;
    const second = await generatePrime(
      half,
      search,
      (candidate) => fitsExponent(candidate) && (candidate > first ? candidate - first : first - candidate) > minDistance,
    );
    const [p, q] = first > second ? [first, second] : [second, first];
    const n = p * q;
    if (bitLength(n) !== bits) continue;
    const lambda = ((p - 1n) * (q - 1n)) / gcd(p - 1n, q - 1n);
    const d = modInverse(e, lambda);
    // A small d would make the key weak; with random primes this practically never happens.
    if (d <= 1n << BigInt(half)) continue;
    const key: RsaPrivateKey = {
      bits,
      n,
      e,
      d,
      p,
      q,
      dp: d % (p - 1n),
      dq: d % (q - 1n),
      qInv: modInverse(q, p),
    };
    if (!passesPairwiseTest(key)) throw new Error('The generated key failed its self-test');
    return key;
  }
}

/** RSA decryption (or signing) of `c` with the private key, the fast way through the Chinese remainder theorem. */
export function privateOperation(key: RsaPrivateKey, c: bigint): bigint {
  const m1 = modPow(c, key.dp, key.p);
  const m2 = modPow(c, key.dq, key.q);
  const h = mod(key.qInv * (m1 - m2), key.p);
  return m2 + h * key.q;
}

/**
 * Checks that the private operation undoes the public one, and that d and the CRT values fit e, p and q: e * d = 1
 * modulo both p - 1 and q - 1 means d works modulo lcm(p - 1, q - 1).
 */
export function passesPairwiseTest(key: RsaPrivateKey): boolean {
  const message = 0x1234567890abcdefn % key.n;
  const encrypted = modPow(message, key.e, key.n);
  return (
    key.p * key.q === key.n &&
    privateOperation(key, encrypted) === message &&
    (key.e * key.d) % (key.p - 1n) === 1n &&
    (key.e * key.d) % (key.q - 1n) === 1n &&
    (key.q * key.qInv) % key.p === 1n
  );
}
