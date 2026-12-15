import { generateUuid, generateUuids, type RandomBytes } from './uuid';

const zeros: RandomBytes = (count) => new Uint8Array(count);
const ones: RandomBytes = (count) => new Uint8Array(count).fill(0xff);
const counting: RandomBytes = (count) => Uint8Array.from({ length: count }, (_, index) => index * 17);

const SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('generateUuid', () => {
  it('formats 16 bytes as five lowercase hex groups', () => {
    expect(generateUuid('v4', counting)).toMatch(SHAPE);
    expect(generateUuid('v7', counting, 0)).toMatch(SHAPE);
  });

  it('sets the version 4 and variant bits whatever the random bytes are', () => {
    expect(generateUuid('v4', zeros)).toBe('00000000-0000-4000-8000-000000000000');
    expect(generateUuid('v4', ones)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });

  it('keeps the random bytes outside the version and variant bits', () => {
    expect(generateUuid('v4', counting)).toBe('00112233-4455-4677-8899-aabbccddeeff');
  });

  it('writes the time into the first 48 bits of version 7', () => {
    // 2026-01-01T00:00:00.000Z is 1767225600000 ms, 0x019b76daa800.
    const uuid = generateUuid('v7', zeros, Date.UTC(2026, 0, 1));
    expect(uuid).toBe('019b76da-a800-7000-8000-000000000000');
  });

  it('sets the version 7 and variant bits whatever the random bytes are', () => {
    expect(generateUuid('v7', ones, 0)).toBe('00000000-0000-7fff-bfff-ffffffffffff');
  });

  it('orders version 7 values from different milliseconds by time', () => {
    const earlier = generateUuid('v7', ones, 1_000);
    const later = generateUuid('v7', zeros, 1_001);
    expect(earlier < later).toBe(true);
  });

  it('rejects a random source that returns the wrong number of bytes', () => {
    expect(() => generateUuid('v4', () => new Uint8Array(8))).toThrow('Expected 16 random bytes');
  });

  it('does not modify the array the random source returned', () => {
    const shared = new Uint8Array(16);
    generateUuid('v4', () => shared);
    expect(Array.from(shared)).toEqual(new Array(16).fill(0));
  });
});

describe('generateUuids', () => {
  it('returns the requested number of values', () => {
    expect(generateUuids('v4', 5, counting)).toHaveLength(5);
    expect(generateUuids('v4', 0, counting)).toEqual([]);
  });

  it('asks the random source once per value', () => {
    let calls = 0;
    const source: RandomBytes = (count) => {
      calls += 1;
      return new Uint8Array(count).fill(calls);
    };
    const uuids = generateUuids('v4', 3, source);
    expect(calls).toBe(3);
    expect(new Set(uuids).size).toBe(3);
  });

  it('returns a version 7 batch in ascending order', () => {
    const fills = [0xcc, 0x11, 0x77];
    const source: RandomBytes = (count) => new Uint8Array(count).fill(fills.shift()!);
    const uuids = generateUuids('v7', 3, source, 1_000);
    expect(uuids).toEqual([...uuids].sort());
    expect(uuids[0]).toBe('00000000-03e8-7111-9111-111111111111');
  });

  it('keeps a version 4 batch in the order it was generated', () => {
    const fills = [0xcc, 0x11];
    const source: RandomBytes = (count) => new Uint8Array(count).fill(fills.shift()!);
    expect(generateUuids('v4', 2, source)).toEqual([
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      '11111111-1111-4111-9111-111111111111',
    ]);
  });
});
