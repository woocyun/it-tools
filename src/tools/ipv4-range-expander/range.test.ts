import { blockSize, formatCidr, parseIpv4 } from '@/network/ipv4';

import { coveringBlock, expandRange, rangeToBlocks, type ExpandedRange, type RangeResult } from './range';

function rangeOf(start: string, end = ''): ExpandedRange {
  const result = expandRange(start, end);
  if (result.status !== 'ok') throw new Error(`Expected a range for "${start}" and "${end}", got: ${result.message}`);
  return result.range;
}

function notOk(start: string, end = ''): Exclude<RangeResult, { status: 'ok' }> {
  const result = expandRange(start, end);
  if (result.status === 'ok') throw new Error(`Expected no range for "${start}" and "${end}"`);
  return result;
}

function cidrs(start: string, end: string): string[] {
  return rangeOf(start, end).blocks.map((block) => block.cidr);
}

/** A small seeded generator (mulberry32), so the random cases are the same on every run. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

describe('expandRange', () => {
  it('splits a range into the fewest CIDR blocks', () => {
    const range = rangeOf('192.0.2.10', '192.0.2.20');
    expect(range.blocks.map((block) => block.cidr)).toEqual([
      '192.0.2.10/31',
      '192.0.2.12/30',
      '192.0.2.16/30',
      '192.0.2.20/32',
    ]);
    expect(range.blocks[1]).toEqual({ cidr: '192.0.2.12/30', first: '192.0.2.12', last: '192.0.2.15', size: 4 });
    expect(range.addresses).toBe(11);
    expect(range.swapped).toBe(false);
    expect(range.covering).toEqual({
      cidr: '192.0.2.0/27',
      first: '192.0.2.0',
      last: '192.0.2.31',
      size: 32,
      extra: 21,
    });
  });

  it('gives one block when the range is already a CIDR block', () => {
    const range = rangeOf('198.51.100.0', '198.51.100.255');
    expect(range.blocks.map((block) => block.cidr)).toEqual(['198.51.100.0/24']);
    expect(range.covering.cidr).toBe('198.51.100.0/24');
    expect(range.covering.extra).toBe(0);
  });

  it('crosses octet boundaries', () => {
    expect(cidrs('203.0.113.250', '203.0.114.5')).toEqual([
      '203.0.113.250/31',
      '203.0.113.252/30',
      '203.0.114.0/30',
      '203.0.114.4/31',
    ]);
    expect(rangeOf('203.0.113.250', '203.0.114.5').covering.cidr).toBe('203.0.112.0/22');
  });

  it('accepts the addresses in either order and says they were swapped', () => {
    const range = rangeOf('192.0.2.20', '192.0.2.10');
    expect(range.swapped).toBe(true);
    expect(range.start).toBe('192.0.2.10');
    expect(range.end).toBe('192.0.2.20');
    expect(range.blocks).toEqual(rangeOf('192.0.2.10', '192.0.2.20').blocks);
  });

  it('gives a /32 for a single address', () => {
    const same = rangeOf('192.0.2.7', '192.0.2.7');
    expect(same.blocks.map((block) => block.cidr)).toEqual(['192.0.2.7/32']);
    expect(same.addresses).toBe(1);
    expect(same.covering).toEqual({ cidr: '192.0.2.7/32', first: '192.0.2.7', last: '192.0.2.7', size: 1, extra: 0 });
    expect(same.oneAddress).toBe(false);
  });

  it('treats one filled field as a single address', () => {
    expect(cidrs('192.0.2.7', '')).toEqual(['192.0.2.7/32']);
    expect(cidrs('', '192.0.2.7')).toEqual(['192.0.2.7/32']);
    expect(rangeOf('192.0.2.7').oneAddress).toBe(true);
  });

  it('covers the whole address space with /0', () => {
    const range = rangeOf('0.0.0.0', '255.255.255.255');
    expect(range.blocks).toEqual([{ cidr: '0.0.0.0/0', first: '0.0.0.0', last: '255.255.255.255', size: 2 ** 32 }]);
    expect(range.addresses).toBe(2 ** 32);
    expect(range.covering.cidr).toBe('0.0.0.0/0');
    expect(range.covering.extra).toBe(0);
  });

  it('needs 62 blocks in the worst case', () => {
    const range = rangeOf('0.0.0.1', '255.255.255.254');
    expect(range.blocks).toHaveLength(62);
    expect(range.blocks[0].cidr).toBe('0.0.0.1/32');
    expect(range.blocks[1].cidr).toBe('0.0.0.2/31');
    expect(range.blocks[31].cidr).toBe('128.0.0.0/2');
    expect(range.blocks[61].cidr).toBe('255.255.255.254/32');
    expect(range.addresses).toBe(2 ** 32 - 2);
    expect(range.covering.cidr).toBe('0.0.0.0/0');
    expect(range.covering.extra).toBe(2);
  });

  it('handles the ends of the address space', () => {
    expect(cidrs('255.255.255.255', '255.255.255.255')).toEqual(['255.255.255.255/32']);
    expect(cidrs('128.0.0.0', '255.255.255.255')).toEqual(['128.0.0.0/1']);
    expect(cidrs('0.0.0.0', '127.255.255.255')).toEqual(['0.0.0.0/1']);
    expect(rangeOf('127.255.255.255', '128.0.0.0').covering.cidr).toBe('0.0.0.0/0');
  });

  it('reads a range typed in the start field', () => {
    const range = rangeOf('192.0.2.10-192.0.2.20');
    expect(range.fromOneField).toBe(true);
    expect(range.blocks).toEqual(rangeOf('192.0.2.10', '192.0.2.20').blocks);
    expect(rangeOf(' 192.0.2.20 - 192.0.2.10 ').swapped).toBe(true);
    expect(cidrs('192.0.2.10\u2013192.0.2.11', '')).toEqual(['192.0.2.10/31']);
    expect(cidrs('192.0.2.10 \u2014 192.0.2.11', '')).toEqual(['192.0.2.10/31']);
    expect(rangeOf('192.0.2.10', '192.0.2.20').fromOneField).toBe(false);
  });

  it('ignores surrounding space', () => {
    expect(cidrs('  192.0.2.10 ', ' 192.0.2.11  ')).toEqual(['192.0.2.10/31']);
  });

  it('reads empty and unfinished input as incomplete, not as an error', () => {
    expect(notOk('', '')).toEqual({ status: 'empty', message: 'Enter a start and an end address.' });
    expect(notOk('  ', ' ').status).toBe('empty');
    expect(notOk('192.0.2', '')).toEqual({ status: 'incomplete', message: 'The start address is incomplete.' });
    expect(notOk('192.0.2.10', '192.0.')).toEqual({ status: 'incomplete', message: 'The end address is incomplete.' });
    expect(notOk('192.0.2.10-').status).toBe('incomplete');
    expect(notOk('192.0.2.10 - 192.0').status).toBe('incomplete');
    expect(notOk('-192.0.2.10').status).toBe('incomplete');
  });

  it('gives a short message for invalid addresses', () => {
    expect(notOk('192.0.2.300', '192.0.2.10')).toEqual({
      status: 'error',
      message: 'The start address is not an IPv4 address.',
    });
    expect(notOk('192.0.2.10', 'example')).toEqual({ status: 'error', message: 'The end address is not an IPv4 address.' });
    expect(notOk('192.0.2.1.5', '').status).toBe('error');
    expect(notOk('192.0.02.1', '').status).toBe('error');
    expect(notOk('192.0.2.10-192.0.2.999').status).toBe('error');
    expect(notOk('192.0.2.10-192.0.2.20', '192.0.2.30').message).toMatch(/not both/);
  });

  it('reports an invalid address before an unfinished one', () => {
    expect(notOk('192.0.', '192.0.2.300')).toEqual({ status: 'error', message: 'The end address is not an IPv4 address.' });
  });
});

describe('rangeToBlocks', () => {
  /** Every address covered by the blocks, in order, from brute-force expansion. */
  function addressesIn(start: number, end: number): number[] {
    return rangeToBlocks(start, end).flatMap(({ address, prefix }) =>
      Array.from({ length: blockSize(prefix) }, (_, offset) => address + offset),
    );
  }

  it('covers random small ranges exactly, once each, with aligned blocks that could not be merged', () => {
    const next = random(42);
    for (let run = 0; run < 500; run++) {
      // Some ranges start near the top of the address space, to exercise the upper half.
      const base = run % 5 === 0 ? 2 ** 32 - 1 - next(2000) : next(2 ** 32);
      const length = next(Math.min(600, 2 ** 32 - base));
      const start = base;
      const end = start + length;

      const covered = addressesIn(start, end);
      const expected = Array.from({ length: end - start + 1 }, (_, offset) => start + offset);
      // Equal sorted lists of the same length mean every address appears exactly once.
      expect(covered).toEqual(expected);

      const blocks = rangeToBlocks(start, end);
      for (const { address, prefix } of blocks) {
        expect(address % blockSize(prefix)).toBe(0);
      }
      // Two neighbouring blocks of the same size that form one aligned block would mean the list is not the shortest.
      for (let index = 1; index < blocks.length; index++) {
        const [left, right] = [blocks[index - 1], blocks[index]];
        const mergeable = left.prefix === right.prefix && left.address % blockSize(left.prefix - 1) === 0;
        expect(mergeable).toBe(false);
      }
    }
  });

  it('matches a brute-force count of the fewest blocks on every range inside 0.0.0.0/26', () => {
    // The fewest blocks for a range, found by trying every aligned block that starts at each address.
    const fewest = (start: number, end: number): number => {
      const best = new Array<number>(end - start + 2).fill(Infinity);
      best[0] = 0;
      for (let at = 0; at <= end - start; at++) {
        for (let size = 1; start + at + size - 1 <= end; size *= 2) {
          if ((start + at) % size !== 0) break;
          best[at + size] = Math.min(best[at + size], best[at] + 1);
        }
      }
      return best[end - start + 1];
    };
    for (let start = 0; start < 64; start++) {
      for (let end = start; end < 64; end++) {
        expect(rangeToBlocks(start, end)).toHaveLength(fewest(start, end));
      }
    }
  });
});

describe('coveringBlock', () => {
  it('is the smallest block that holds both ends', () => {
    const block = (start: string, end: string) => {
      const { address, prefix } = coveringBlock(parseIpv4(start)!, parseIpv4(end)!);
      return formatCidr(address, prefix);
    };
    expect(block('192.0.2.10', '192.0.2.20')).toBe('192.0.2.0/27');
    expect(block('192.0.2.15', '192.0.2.16')).toBe('192.0.2.0/27');
    expect(block('192.0.2.16', '192.0.2.17')).toBe('192.0.2.16/31');
    expect(block('192.0.2.5', '192.0.2.5')).toBe('192.0.2.5/32');
  });
});
