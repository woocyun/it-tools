import type { RandomBytes } from '@/crypto/random';

import {
  candidatePorts,
  checkRange,
  COMMON_PORT_NUMBERS,
  COMMON_PORTS,
  DYNAMIC_PORTS,
  generatePorts,
  MAX_QUANTITY,
  randomBelow,
  readPort,
  USER_PORTS,
} from './ports';

const none: ReadonlySet<number> = new Set();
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

/** A deterministic source that looks random: a 32-bit xorshift generator. */
function xorshift(seed: number): RandomBytes {
  let state = seed >>> 0 || 1;
  return (count) =>
    Uint8Array.from({ length: count }, () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      state >>>= 0;
      return state & 0xff;
    });
}

describe('COMMON_PORTS', () => {
  it('lists each port once, every one a user port', () => {
    expect(COMMON_PORT_NUMBERS.size).toBe(COMMON_PORTS.length);
    for (const { port } of COMMON_PORTS) {
      expect(port).toBeGreaterThanOrEqual(USER_PORTS.min);
      expect(port).toBeLessThanOrEqual(USER_PORTS.max);
    }
  });

  it('includes the usual suspects', () => {
    for (const port of [3000, 3306, 5432, 6379, 8080, 8081, 8443, 9200, 27017]) {
      expect(COMMON_PORT_NUMBERS.has(port)).toBe(true);
    }
  });
});

describe('the ranges', () => {
  it('splits 1024 to 65535 as RFC 6335 does', () => {
    expect(USER_PORTS).toEqual({ min: 1024, max: 49151 });
    expect(DYNAMIC_PORTS).toEqual({ min: 49152, max: 65535 });
  });
});

describe('readPort', () => {
  it('reads whole numbers in digits', () => {
    expect(readPort('8000')).toBe(8000);
    expect(readPort(' 1 ')).toBe(1);
    expect(readPort('070000')).toBe(70000);
  });

  it('rejects anything else', () => {
    for (const text of ['', ' ', '-1', '1.5', '1e3', '0x10', 'abc', '1234567']) expect(readPort(text)).toBeNull();
  });
});

describe('checkRange', () => {
  it('accepts a range with enough ports and counts them', () => {
    expect(checkRange(1024, 49151, 5, none)).toEqual({ ok: true, available: 48128 });
    expect(checkRange(80, 80, 1, none)).toEqual({ ok: true, available: 1 });
  });

  it('leaves skipped ports out of the count', () => {
    expect(checkRange(3000, 3001, 1, COMMON_PORT_NUMBERS)).toEqual({
      ok: false,
      error: 'The range has no ports once common ports are skipped, fewer than the 1 asked for.',
    });
    expect(checkRange(2999, 3002, 2, COMMON_PORT_NUMBERS)).toEqual({ ok: true, available: 2 });
  });

  it('explains a missing bound, one out of range, and bounds the wrong way round', () => {
    expect(checkRange(null, 2000, 1, none)).toEqual({
      ok: false,
      error: 'Enter a minimum and a maximum as whole numbers from 1 to 65535.',
    });
    expect(checkRange(0, 2000, 1, none)).toEqual({ ok: false, error: 'Ports run from 1 to 65535.' });
    expect(checkRange(1024, 65536, 1, none)).toEqual({ ok: false, error: 'Ports run from 1 to 65535.' });
    expect(checkRange(2000, 1999, 1, none)).toEqual({ ok: false, error: 'The minimum is above the maximum.' });
  });

  it('says when the range holds fewer ports than asked for', () => {
    expect(checkRange(1024, 1025, 3, none)).toEqual({
      ok: false,
      error: 'The range has only 2 ports, fewer than the 3 asked for.',
    });
    expect(checkRange(5432, 5433, 2, COMMON_PORT_NUMBERS)).toEqual({
      ok: false,
      error: 'The range has only 1 port once common ports are skipped, fewer than the 2 asked for.',
    });
  });
});

describe('candidatePorts', () => {
  it('lists the range in order without the skipped ports', () => {
    expect(candidatePorts({ min: 2999, max: 3002 }, COMMON_PORT_NUMBERS)).toEqual([2999, 3002]);
    expect(candidatePorts({ min: 2999, max: 3002 }, none)).toEqual([2999, 3000, 3001, 3002]);
  });
});

describe('randomBelow', () => {
  it('maps two bytes, high byte first, to a number below the bound', () => {
    expect(randomBelow(1000, () => Uint8Array.of(0x01, 0x02))).toBe(258);
    expect(randomBelow(256, () => Uint8Array.of(0x01, 0x02))).toBe(2);
    expect(randomBelow(65536, ones)).toBe(65535);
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

  it('gives up on a random source that never returns a usable number', () => {
    expect(() => randomBelow(3, ones)).toThrow('no usable bytes');
  });

  it('rejects a bound it cannot draw from', () => {
    for (const bound of [0, -1, 1.5, 65537]) expect(() => randomBelow(bound, zeros)).toThrow('Invalid bound');
  });
});

describe('generatePorts', () => {
  it('returns as many different ports as asked, all inside the range', () => {
    for (const range of [USER_PORTS, DYNAMIC_PORTS, { min: 1, max: 1023 }]) {
      const source = xorshift(12345);
      for (let round = 0; round < 50; round++) {
        const ports = generatePorts(range, MAX_QUANTITY, none, source);
        expect(ports).toHaveLength(MAX_QUANTITY);
        expect(new Set(ports).size).toBe(MAX_QUANTITY);
        for (const port of ports) {
          expect(Number.isInteger(port)).toBe(true);
          expect(port).toBeGreaterThanOrEqual(range.min);
          expect(port).toBeLessThanOrEqual(range.max);
        }
      }
    }
  });

  it('never returns a skipped port', () => {
    const source = xorshift(99);
    // A range packed with common ports, so that skipping them matters on most draws.
    const range = { min: 2999, max: 3307 };
    for (let round = 0; round < 500; round++) {
      for (const port of generatePorts(range, 5, COMMON_PORT_NUMBERS, source)) {
        expect(COMMON_PORT_NUMBERS.has(port)).toBe(false);
      }
    }
  });

  it('uses every port when asked for the whole range', () => {
    const ports = generatePorts({ min: 2999, max: 3002 }, 2, COMMON_PORT_NUMBERS, zeros);
    expect([...ports].sort()).toEqual([2999, 3002]);
    const all = generatePorts({ min: 10, max: 29 }, 20, none, xorshift(7));
    expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, index) => 10 + index));
  });

  it('picks the lowest port from a source of zeros and the highest from a source of ones', () => {
    expect(generatePorts(USER_PORTS, 1, none, zeros)).toEqual([1024]);
    // 65535 is thrown away for most bounds, so use one that divides 65536.
    expect(generatePorts({ min: 1024, max: 1024 + 255 }, 1, none, ones)).toEqual([1279]);
  });

  it('picks each port of a small range equally often', () => {
    // Three free ports: 3000 and 3001 are skipped. Every 16-bit number once covers each choice exactly equally.
    const range = { min: 2999, max: 3003 };
    const source = counting();
    const counts = new Map<number, number>();
    for (let draw = 0; draw < 65535; draw++) {
      const [port] = generatePorts(range, 1, COMMON_PORT_NUMBERS, source);
      counts.set(port, (counts.get(port) ?? 0) + 1);
    }
    expect(Object.fromEntries(counts)).toEqual({ 2999: 21845, 3002: 21845, 3003: 21845 });
  });

  it('spreads ports over a range about evenly with a random-looking source', () => {
    const range = { min: 50000, max: 50009 };
    const source = xorshift(2024);
    const counts = new Array<number>(10).fill(0);
    for (let draw = 0; draw < 20000; draw++) {
      for (const port of generatePorts(range, 3, none, source)) counts[port - range.min]++;
    }
    // 6000 each on average; a few percent either way is chance.
    for (const count of counts) expect(Math.abs(count - 6000)).toBeLessThan(300);
  });

  it('refuses a range it cannot fill', () => {
    expect(() => generatePorts({ min: 3000, max: 3001 }, 1, COMMON_PORT_NUMBERS, zeros)).toThrow('no ports');
    expect(() => generatePorts({ min: 5, max: 4 }, 1, none, zeros)).toThrow('above the maximum');
    expect(() => generatePorts(USER_PORTS, -1, none, zeros)).toThrow('Invalid quantity');
  });
});
