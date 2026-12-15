export type CharacterSet = 'uppercase' | 'lowercase' | 'digits' | 'symbols';

/** Returns `count` cryptographically random bytes. */
export type RandomBytes = (count: number) => Uint8Array;

/** The sets in the order they are listed and joined into an alphabet. */
export const CHARACTER_SETS: readonly { id: CharacterSet; name: string; characters: string }[] = [
  { id: 'uppercase', name: 'Uppercase', characters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  { id: 'lowercase', name: 'Lowercase', characters: 'abcdefghijklmnopqrstuvwxyz' },
  { id: 'digits', name: 'Digits', characters: '0123456789' },
  // Every printable ASCII character that is not a letter, a digit or the space.
  { id: 'symbols', name: 'Symbols', characters: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~' },
];

export type CharacterSetChoice = Readonly<Record<CharacterSet, boolean>>;

/** The characters of every chosen set. Empty when none is chosen. */
export function buildAlphabet(choice: CharacterSetChoice): string {
  return CHARACTER_SETS.filter((set) => choice[set.id])
    .map((set) => set.characters)
    .join('');
}

/**
 * How many rounds of random bytes may yield nothing before the source is
 * taken to be broken. A working source fails one round less than half the time.
 */
const MAX_EMPTY_ROUNDS = 64;

/**
 * Generates `length` characters, each drawn independently and uniformly from
 * `alphabet`.
 *
 * A byte is used only if it falls below the largest multiple of the alphabet
 * size that fits in a byte, and is otherwise thrown away. Taking every byte
 * modulo the alphabet size would make the first few characters of the alphabet
 * more likely than the rest.
 *
 * The alphabet must hold between 1 and 256 distinct single-code-unit characters.
 */
export function generateToken(alphabet: string, length: number, randomBytes: RandomBytes): string {
  const size = alphabet.length;
  if (size === 0) throw new Error('The alphabet is empty');
  if (size > 256) throw new Error(`The alphabet has ${size} characters, more than a byte can pick from`);
  if (!Number.isInteger(length) || length < 0) throw new Error(`Invalid length: ${length}`);

  const limit = 256 - (256 % size);
  let token = '';
  let emptyRounds = 0;
  while (token.length < length) {
    const before = token.length;
    for (const byte of randomBytes(length - before)) {
      if (byte < limit && token.length < length) token += alphabet[byte % size];
    }
    if (token.length > before) {
      emptyRounds = 0;
    } else if (++emptyRounds === MAX_EMPTY_ROUNDS) {
      throw new Error('The random source returned no usable bytes');
    }
  }
  return token;
}

/**
 * Bits of entropy in a token of `length` characters drawn uniformly from an
 * alphabet of `alphabetSize`, rounded down.
 */
export function entropyBits(alphabetSize: number, length: number): number {
  if (alphabetSize < 2 || length < 1) return 0;
  return Math.floor(length * Math.log2(alphabetSize));
}
