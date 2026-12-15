import type { RandomBytes } from '@/crypto/random';

/** The lowest and highest TCP and UDP port numbers. Port 0 asks the system for any free port, so it is never picked. */
export const PORT_MIN = 1;
export const PORT_MAX = 65535;

export const MAX_QUANTITY = 20;

export type PortRange = { min: number; max: number };

/** IANA's user (registered) ports, RFC 6335 section 6. Services register here, but most numbers are free locally. */
export const USER_PORTS: PortRange = { min: 1024, max: 49151 };

/** The dynamic and private ports, RFC 6335 section 6. Never registered; systems also pick these for outgoing connections. */
export const DYNAMIC_PORTS: PortRange = { min: 49152, max: 65535 };

/** The first port that is not a system (well-known) port. */
export const FIRST_USER_PORT = USER_PORTS.min;

/**
 * Ports that popular services and development tools listen on by default, so a random port should avoid them. Short
 * on purpose: this is not the IANA registry, only the defaults most likely to be running on a developer's machine.
 */
export const COMMON_PORTS: readonly { port: number; use: string }[] = [
  { port: 1433, use: 'Microsoft SQL Server' },
  { port: 1521, use: 'Oracle Database listener' },
  { port: 1883, use: 'MQTT' },
  { port: 2375, use: 'Docker daemon, plain TCP' },
  { port: 2376, use: 'Docker daemon, TLS' },
  { port: 3000, use: 'Node.js, Rails and Grafana development servers' },
  { port: 3001, use: 'second development server, when 3000 is taken' },
  { port: 3306, use: 'MySQL and MariaDB' },
  { port: 4200, use: 'Angular CLI development server' },
  { port: 5000, use: 'Flask development server; AirPlay Receiver on macOS' },
  { port: 5173, use: 'Vite development server' },
  { port: 5432, use: 'PostgreSQL' },
  { port: 5672, use: 'RabbitMQ (AMQP)' },
  { port: 6379, use: 'Redis' },
  { port: 7000, use: 'AirPlay Receiver on macOS' },
  { port: 8000, use: 'Django and Python http.server' },
  { port: 8080, use: 'HTTP alternate, Tomcat and many proxies' },
  { port: 8081, use: 'Metro, the React Native and Expo bundler' },
  { port: 8443, use: 'HTTPS alternate' },
  { port: 8888, use: 'Jupyter Notebook' },
  { port: 9000, use: 'PHP-FPM and MinIO' },
  { port: 9090, use: 'Prometheus' },
  { port: 9200, use: 'Elasticsearch and OpenSearch' },
  { port: 11211, use: 'Memcached' },
  { port: 27017, use: 'MongoDB' },
];

export const COMMON_PORT_NUMBERS: ReadonlySet<number> = new Set(COMMON_PORTS.map((entry) => entry.port));

/** Reads a port typed in a field: a whole number in digits, or null. Range checks are left to `checkRange`. */
export function readPort(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,6}$/.test(trimmed)) return null;
  return Number(trimmed);
}

/** The ports in `range` that are not skipped, in ascending order. The range must already be valid. */
export function candidatePorts(range: PortRange, skipped: ReadonlySet<number>): number[] {
  const ports: number[] = [];
  for (let port = range.min; port <= range.max; port++) {
    if (!skipped.has(port)) ports.push(port);
  }
  return ports;
}

export type RangeCheck = { ok: true; available: number } | { ok: false; error: string };

/** Checks that a range holds at least `quantity` ports that are not skipped. Null bounds are fields that are not numbers. */
export function checkRange(
  min: number | null,
  max: number | null,
  quantity: number,
  skipped: ReadonlySet<number>,
): RangeCheck {
  if (min === null || max === null) {
    return { ok: false, error: `Enter a minimum and a maximum as whole numbers from ${PORT_MIN} to ${PORT_MAX}.` };
  }
  if (min < PORT_MIN || max > PORT_MAX) {
    return { ok: false, error: `Ports run from ${PORT_MIN} to ${PORT_MAX}.` };
  }
  if (min > max) return { ok: false, error: 'The minimum is above the maximum.' };
  let available = max - min + 1;
  for (const port of skipped) if (port >= min && port <= max) available--;
  if (available < quantity) {
    const free = available === 0 ? 'no ports' : available === 1 ? 'only 1 port' : `only ${available} ports`;
    const skippedNote = available < max - min + 1 ? ' once common ports are skipped' : '';
    return { ok: false, error: `The range has ${free}${skippedNote}, fewer than the ${quantity} asked for.` };
  }
  return { ok: true, available };
}

/**
 * How many rounds of random bytes may yield nothing before the source is taken to be broken. A working source wastes
 * a draw less than half the time.
 */
const MAX_EMPTY_ROUNDS = 64;

/**
 * A uniform random whole number from 0 to `bound - 1`, for a bound from 1 to 65536.
 *
 * Two random bytes make a number from 0 to 65535. It is used only if it falls below the largest multiple of `bound`
 * that fits, and is otherwise drawn again: taking every number modulo `bound` would make the low results more likely.
 */
export function randomBelow(bound: number, randomBytes: RandomBytes): number {
  if (!Number.isInteger(bound) || bound < 1 || bound > 65536) throw new Error(`Invalid bound: ${bound}`);
  const limit = 65536 - (65536 % bound);
  for (let round = 0; round < MAX_EMPTY_ROUNDS; round++) {
    const bytes = randomBytes(2);
    if (bytes.length !== 2) throw new Error(`Expected 2 random bytes, got ${bytes.length}`);
    const value = (bytes[0] << 8) | bytes[1];
    if (value < limit) return value % bound;
  }
  throw new Error('The random source returned no usable bytes');
}

/**
 * Picks `quantity` different ports from `range`, leaving out the skipped ones, each choice uniform among the ports
 * still left. Returned in the order drawn. Throws if the range is invalid or holds too few ports; check it first with
 * `checkRange`.
 */
export function generatePorts(
  range: PortRange,
  quantity: number,
  skipped: ReadonlySet<number>,
  randomBytes: RandomBytes,
): number[] {
  if (!Number.isInteger(quantity) || quantity < 0) throw new Error(`Invalid quantity: ${quantity}`);
  const check = checkRange(range.min, range.max, quantity, skipped);
  if (!check.ok) throw new Error(check.error);
  // A partial Fisher-Yates shuffle: each pick swaps a random remaining port to the front, so none repeats.
  const ports = candidatePorts(range, skipped);
  for (let index = 0; index < quantity; index++) {
    const pick = index + randomBelow(ports.length - index, randomBytes);
    [ports[index], ports[pick]] = [ports[pick], ports[index]];
  }
  return ports.slice(0, quantity);
}
