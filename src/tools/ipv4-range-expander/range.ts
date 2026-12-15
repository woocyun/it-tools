import { blockSize, formatCidr, formatIpv4, isPartialIpv4, networkAddress, parseIpv4 } from '@/network/ipv4';

/** A CIDR block given by its first address and prefix length. */
export type Block = { address: number; prefix: number };

export type CidrBlock = {
  /** `address/prefix`. */
  cidr: string;
  first: string;
  last: string;
  size: number;
};

export type ExpandedRange = {
  /** The lower address, after any swap. */
  start: string;
  /** The higher address, after any swap. */
  end: string;
  /** The addresses were entered highest first and have been put in order. */
  swapped: boolean;
  /** Only one address was entered, so the range is that address alone. */
  oneAddress: boolean;
  /** The range was typed as one string, such as `192.0.2.10-192.0.2.20`, in the start field. */
  fromOneField: boolean;
  /** Number of addresses in the range, end included. */
  addresses: number;
  /** The fewest CIDR blocks that cover exactly the range, in address order. */
  blocks: CidrBlock[];
  /** The smallest single CIDR block that contains the whole range. */
  covering: CidrBlock & {
    /** Addresses in the covering block that are outside the range. */
    extra: number;
  };
};

export type RangeResult =
  | { status: 'ok'; range: ExpandedRange }
  /** Nothing entered, or input that is not finished yet: not an error. */
  | { status: 'empty' | 'incomplete'; message: string }
  | { status: 'error'; message: string };

/**
 * The fewest CIDR blocks that together cover the addresses from `start` to `end`, both
 * included, with no overlap. `start` must not be above `end`.
 *
 * Each step takes the largest block that begins at the current address, is aligned to its own
 * size and does not pass `end`. This greedy choice is optimal: any cover must start a block at
 * `start`, and no aligned block starting there can be larger.
 */
export function rangeToBlocks(start: number, end: number): Block[] {
  const blocks: Block[] = [];
  let address = start;
  while (address <= end) {
    let prefix = 32;
    while (prefix > 0) {
      const wider = prefix - 1;
      if (address % blockSize(wider) !== 0 || address + blockSize(wider) - 1 > end) break;
      prefix = wider;
    }
    blocks.push({ address, prefix });
    address += blockSize(prefix);
  }
  return blocks;
}

/** The smallest single CIDR block that contains every address from `start` to `end`. */
export function coveringBlock(start: number, end: number): Block {
  let prefix = 32;
  while (networkAddress(start, prefix) !== networkAddress(end, prefix)) prefix--;
  return { address: networkAddress(start, prefix), prefix };
}

function describe(block: Block): CidrBlock {
  const size = blockSize(block.prefix);
  return {
    cidr: formatCidr(block.address, block.prefix),
    first: formatIpv4(block.address),
    last: formatIpv4(block.address + size - 1),
    size,
  };
}

const RANGE_IN_ONE_FIELD = /^([^\s\-\u2013\u2014]*)\s*[-\u2013\u2014]\s*(.*)$/;

type Parsed = { value: number } | { status: 'incomplete' | 'error'; message: string };

function parseAddress(text: string, which: 'start' | 'end'): Parsed {
  const value = parseIpv4(text);
  if (value !== null) return { value };
  if (isPartialIpv4(text)) return { status: 'incomplete', message: `The ${which} address is incomplete.` };
  return { status: 'error', message: `The ${which} address is not an IPv4 address.` };
}

/**
 * Expands the addresses typed in the start and end fields into CIDR blocks.
 *
 * The addresses may come in either order. If only one is entered, the range is that address
 * alone. The start field may also hold the whole range, as `start-end` (an en or em dash works
 * too, as iOS may type one), when the end field is empty.
 */
export function expandRange(startInput: string, endInput: string): RangeResult {
  let startText = startInput.trim();
  let endText = endInput.trim();
  let fromOneField = false;

  const split = RANGE_IN_ONE_FIELD.exec(startText);
  if (split) {
    if (endText !== '') {
      return { status: 'error', message: 'Type the range in the start field or use both fields, not both.' };
    }
    startText = split[1].trim();
    endText = split[2].trim();
    fromOneField = true;
    if (startText === '') return { status: 'incomplete', message: 'Enter the start address before the dash.' };
    if (endText === '') return { status: 'incomplete', message: 'Enter the end address after the dash.' };
  }

  if (startText === '' && endText === '') {
    return { status: 'empty', message: 'Enter a start and an end address.' };
  }

  const parsed = [
    startText === '' ? null : parseAddress(startText, 'start'),
    endText === '' ? null : parseAddress(endText, 'end'),
  ];
  for (const status of ['error', 'incomplete'] as const) {
    const problem = parsed.find((item) => item !== null && 'status' in item && item.status === status);
    if (problem && 'status' in problem) return { status, message: problem.message };
  }

  const values = parsed.filter((item): item is { value: number } => item !== null).map((item) => item.value);
  const first = values[0];
  const last = values[values.length - 1];
  const swapped = first > last;
  const start = Math.min(first, last);
  const end = Math.max(first, last);
  const covering = coveringBlock(start, end);
  const addresses = end - start + 1;
  const coveringDescribed = describe(covering);

  return {
    status: 'ok',
    range: {
      start: formatIpv4(start),
      end: formatIpv4(end),
      swapped,
      oneAddress: values.length === 1,
      fromOneField,
      addresses,
      blocks: rangeToBlocks(start, end).map(describe),
      covering: { ...coveringDescribed, extra: coveringDescribed.size - addresses },
    },
  };
}
