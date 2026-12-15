import {
  checkPassword,
  formatDuration,
  hashPassword,
  lengthWarning,
  makeSalt,
  parseHash,
  passwordBytes,
} from './bcrypt';

/** Predictable bytes, so tests can see where the salt came from. */
const countingBytes = (count: number) => Uint8Array.from({ length: count }, (_, i) => i);

/** Made-up passwords: "p\u00e4ssw\u00f6rd-\u65e5\u672c" is "passwoerd" with umlauts and two kanji. */
const UMLAUT_KANJI = 'p\u00e4ssw\u00f6rd-\u65e5\u672c';
const LONG = 'a'.repeat(72) + 'ZZZZ';

describe('known hashes', () => {
  // The first three are from the Openwall crypt_blowfish test vectors. The $2y$ ones were made
  // with Apache's htpasswd (-B -C 5), a separate implementation.
  const vectors: [string, string][] = [
    ['U*U', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW'],
    ['', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.7uG0VCzI2bS7j6ymqJi9CdcdxiRTWNy'],
    ['U*U*', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.VGOzA784oUp/Z0DY336zx7pLYAy0lwK'],
    ['correct horse battery staple', '$2y$05$8x4de3ssw9Sh8E6hNjBFDu/MEu2i9p4et6tVJLQlmLI038N3x.PFy'],
    ['Tr0ub4dor&3', '$2y$05$mJr2EeFai/scetJplw4kxO8QJ5.o8fCxEKI9WaGkc70hAYANFYJ0G'],
    [UMLAUT_KANJI, '$2y$05$/Hv23AmDrQS9QsiXh4rUxujc.uYz3GvkXwHlZizQZ1MSDi1bGs.tW'],
    [LONG, '$2y$05$2k31Ny2yHa70SOW9BSYgP.nQHlcVERP0ruNU4JVX7nGNB0R7hGGnq'],
    // $2b$ differs from $2y$ only in name, so the same checksum holds.
    ['Tr0ub4dor&3', '$2b$05$mJr2EeFai/scetJplw4kxO8QJ5.o8fCxEKI9WaGkc70hAYANFYJ0G'],
  ];

  it.each(vectors)('matches %j', async (password, hash) => {
    await expect(checkPassword(password, hash)).resolves.toMatchObject({ ok: true, match: true });
  });

  // The long one still matches: the extra character is past the 72nd byte.
  it.each(vectors)('rejects a wrong password for %j', async (password, hash) => {
    await expect(checkPassword(`${password}!`, hash)).resolves.toMatchObject({
      ok: true,
      match: password === LONG,
    });
  });

  it('accepts surrounding white space in the hash', async () => {
    await expect(
      checkPassword('U*U', '  $2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW\n'),
    ).resolves.toMatchObject({ ok: true, match: true });
  });

  it('reports the parts of the hash', async () => {
    await expect(checkPassword('U*U', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW')).resolves.toEqual({
      ok: true,
      match: true,
      hash: {
        version: '2a',
        cost: 5,
        salt: 'CCCCCCCCCCCCCCCCCCCCC.',
        checksum: 'E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW',
      },
    });
  });
});

describe('hashPassword', () => {
  it('makes a $2b$ hash from the random salt that checks out', async () => {
    const hash = await hashPassword('correct horse', 4, countingBytes);
    expect(hash).toMatch(/^\$2b\$04\$[./A-Za-z0-9]{53}$/);
    expect(hash.slice(0, 29)).toBe(makeSalt(4, countingBytes));
    await expect(checkPassword('correct horse', hash)).resolves.toMatchObject({ match: true });
    await expect(checkPassword('correct horsf', hash)).resolves.toMatchObject({ match: false });
  });

  it('round-trips a non-ASCII password', async () => {
    const hash = await hashPassword(UMLAUT_KANJI, 4, countingBytes);
    await expect(checkPassword(UMLAUT_KANJI, hash)).resolves.toMatchObject({ match: true });
    await expect(checkPassword('passwoerd-', hash)).resolves.toMatchObject({ match: false });
  });

  it('gives a different hash for a different salt', async () => {
    const other = (count: number) => new Uint8Array(count).fill(7);
    const a = await hashPassword('same', 4, countingBytes);
    const b = await hashPassword('same', 4, other);
    expect(a).not.toBe(b);
  });

  it('reports progress up to 1', async () => {
    const fractions: number[] = [];
    await hashPassword('x', 4, countingBytes, (fraction) => fractions.push(fraction));
    expect(fractions.at(-1)).toBe(1);
  });

  it('asks for 16 random bytes', () => {
    const counts: number[] = [];
    makeSalt(10, (count) => {
      counts.push(count);
      return countingBytes(count);
    });
    expect(counts).toEqual([16]);
  });

  it('writes the cost with two digits', () => {
    expect(makeSalt(4, countingBytes)).toMatch(/^\$2b\$04\$.{22}$/);
    expect(makeSalt(16, countingBytes)).toMatch(/^\$2b\$16\$/);
  });

  it.each([3, 17, 10.5])('refuses a cost of %p', (cost) => {
    expect(() => makeSalt(cost, countingBytes)).toThrow(RangeError);
  });
});

describe('the 72-byte limit', () => {
  it('ignores bytes after the 72nd', async () => {
    const hash = await hashPassword('b'.repeat(72), 4, countingBytes);
    await expect(checkPassword('b'.repeat(72) + 'anything else', hash)).resolves.toMatchObject({ match: true });
    await expect(checkPassword('b'.repeat(71), hash)).resolves.toMatchObject({ match: false });
  });

  it('cuts a character in two when the limit falls inside it', async () => {
    // 71 ASCII bytes and then "\u00e4" (2 bytes): only its first byte is read.
    const hash = await hashPassword('c'.repeat(71) + '\u00e4', 4, countingBytes);
    await expect(checkPassword('c'.repeat(71) + '\u00e5', hash)).resolves.toMatchObject({ match: true });
  });

  it('counts UTF-8 bytes, not characters', () => {
    expect(passwordBytes('abc')).toBe(3);
    expect(passwordBytes(UMLAUT_KANJI)).toBe(17);
    expect(passwordBytes('\u{1F511}')).toBe(4);
  });

  it('warns only past 72 bytes', () => {
    expect(lengthWarning('a'.repeat(72))).toBeNull();
    expect(lengthWarning('a'.repeat(73))).toBe(
      'This password is 73 bytes in UTF-8. Bcrypt reads only the first 72 and ignores the other 1, ' +
        'so any password that starts with the same 72 bytes matches the hash.',
    );
    // 24 characters of 3 bytes each is exactly 72; one more is over.
    expect(lengthWarning('\u65e5'.repeat(24))).toBeNull();
    expect(lengthWarning('\u65e5'.repeat(25))).toContain('75 bytes');
  });
});

describe('parseHash', () => {
  it.each([
    ['', 'Enter a bcrypt hash.'],
    ['   ', 'Enter a bcrypt hash.'],
    ['5f4dcc3b5aa765d61d8327deb882cf99', 'Not a bcrypt hash: it should start with $2a$, $2b$ or $2y$.'],
    ['$1$abc$def', 'Not a bcrypt hash: it should start with $2a$, $2b$ or $2y$.'],
    ['$2x$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW', '$2x$ hashes are not supported: use $2a$, $2b$ or $2y$.'],
    ['$2$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW', '$2$ hashes are not supported: use $2a$, $2b$ or $2y$.'],
    ['$2b$5$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW', 'The cost after the version should be two digits followed by $, as in $2b$10$.'],
    ['$2b$03$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW', 'A cost of 3 is outside the range bcrypt allows, 04 to 31.'],
    ['$2b$32$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW', 'A cost of 32 is outside the range bcrypt allows, 04 to 31.'],
    ['$2b$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOe', 'A bcrypt hash is 60 characters long; this one is 59.'],
    ['$2b$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeWW', 'A bcrypt hash is 60 characters long; this one is 61.'],
    ['$2b$05$CCCCCCCCCCCCCCCCCCCCC+E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW', 'The salt and checksum may only contain letters, digits, "." and "/".'],
  ])('refuses %j', (hash, error) => {
    expect(parseHash(hash)).toEqual({ ok: false, error });
  });

  it('accepts the highest cost the format allows', () => {
    expect(parseHash('$2y$31$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW')).toMatchObject({
      ok: true,
      version: '2y',
      cost: 31,
    });
  });

  it('gives the same error from checkPassword', async () => {
    await expect(checkPassword('x', 'not a hash')).resolves.toEqual({
      ok: false,
      error: 'Not a bcrypt hash: it should start with $2a$, $2b$ or $2y$.',
    });
  });
});

describe('formatDuration', () => {
  it.each([
    [0.2, '1 ms'],
    [45.4, '45 ms'],
    [999, '999 ms'],
    [1340, '1.3 s'],
    [12_400, '12 s'],
  ])('formats %p ms as %p', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});
