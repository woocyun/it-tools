import { generateUlid, generateUlids, MAX_TIME, type RandomBytes } from './ulid';

const zeros: RandomBytes = (count) => new Uint8Array(count);
const ones: RandomBytes = (count) => new Uint8Array(count).fill(0xff);
const counting: RandomBytes = (count) => Uint8Array.from({ length: count }, (_, index) => index * 17);

const SHAPE = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;

describe('generateUlid', () => {
  it('returns 26 characters of Crockford Base32', () => {
    expect(generateUlid(counting)).toMatch(SHAPE);
    expect(generateUlid(ones, MAX_TIME)).toMatch(SHAPE);
  });

  it('writes the time into the first 10 characters', () => {
    // The example in the ULID specification.
    expect(generateUlid(zeros, 1469918176385)).toBe('01ARYZ6S410000000000000000');
    // 2026-01-01T00:00:00.000Z is 1767225600000 ms.
    expect(generateUlid(zeros, Date.UTC(2026, 0, 1))).toBe('01KDVDNA000000000000000000');
  });

  it('writes the random bytes into the last 16 characters', () => {
    expect(generateUlid(zeros, 0)).toBe('00000000000000000000000000');
    expect(generateUlid(ones, 0)).toBe('0000000000ZZZZZZZZZZZZZZZZ');
    expect(generateUlid(counting, 0)).toBe('0000000000008J4CT4ANK7F24S');
  });

  it('puts the first random bit first and the last one last', () => {
    const first: RandomBytes = () => Uint8Array.of(0x80, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const last: RandomBytes = () => Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
    expect(generateUlid(first, 0)).toBe('0000000000G000000000000000');
    expect(generateUlid(last, 0)).toBe('00000000000000000000000001');
  });

  it('holds times up to 48 bits', () => {
    expect(generateUlid(zeros, MAX_TIME)).toBe('7ZZZZZZZZZ0000000000000000');
  });

  it('drops a fraction of a millisecond', () => {
    expect(generateUlid(zeros, 1469918176385.9)).toBe('01ARYZ6S410000000000000000');
  });

  it('rejects a time that does not fit', () => {
    expect(() => generateUlid(zeros, MAX_TIME + 1)).toThrow('does not fit in a ULID');
    expect(() => generateUlid(zeros, -1)).toThrow('does not fit in a ULID');
    expect(() => generateUlid(zeros, Number.NaN)).toThrow('does not fit in a ULID');
  });

  it('orders values from different milliseconds by time', () => {
    const earlier = generateUlid(ones, 1_000);
    const later = generateUlid(zeros, 1_001);
    expect(earlier < later).toBe(true);
  });

  it('rejects a random source that returns the wrong number of bytes', () => {
    expect(() => generateUlid(() => new Uint8Array(16))).toThrow('Expected 10 random bytes');
  });

  it('does not modify the array the random source returned', () => {
    const shared = new Uint8Array(10).fill(0xab);
    generateUlid(() => shared);
    expect(Array.from(shared)).toEqual(new Array(10).fill(0xab));
  });
});

describe('generateUlids', () => {
  it('returns the requested number of values', () => {
    expect(generateUlids(5, counting)).toHaveLength(5);
    expect(generateUlids(0, counting)).toEqual([]);
  });

  it('asks the random source once per value', () => {
    let calls = 0;
    const source: RandomBytes = (count) => {
      calls += 1;
      return new Uint8Array(count).fill(calls);
    };
    const ulids = generateUlids(3, source);
    expect(calls).toBe(3);
    expect(new Set(ulids).size).toBe(3);
  });

  it('gives every value in a batch the same time', () => {
    const ulids = generateUlids(4, counting, 1469918176385);
    expect(ulids.every((ulid) => ulid.startsWith('01ARYZ6S41'))).toBe(true);
  });

  it('returns a batch in ascending order', () => {
    const fills = [0xcc, 0x11, 0x77];
    const source: RandomBytes = (count) => new Uint8Array(count).fill(fills.shift()!);
    expect(generateUlids(3, source, 0)).toEqual([
      '0000000000248H248H248H248H',
      '0000000000EXVQEXVQEXVQEXVQ',
      '0000000000SK6CSK6CSK6CSK6C',
    ]);
  });
});
