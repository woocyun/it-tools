import {
  DEFAULT_OPTIONS,
  normalizeAddress,
  normalizeAll,
  splitEntries,
  splitNameAddress,
  type Options,
} from './email-normalizer';
import { PROVIDERS, providerFor } from './providers';
import { formatLocal, parseAddress } from './syntax';

/** Every rule off except the ones that are always on. */
const NONE: Options = {
  lowercaseLocal: false,
  removeTags: false,
  tagsForAllDomains: false,
  gmailDots: false,
  protonSeparators: false,
  googlemail: false,
  asciiDomain: false,
  dedupe: false,
};

function norm(address: string, options: Partial<Options> = {}): string {
  const result = normalizeAddress(address, { ...DEFAULT_OPTIONS, ...options });
  if (!result.ok) throw new Error(result.reason);
  return result.normalized;
}

function reason(address: string): string {
  const result = normalizeAddress(address, DEFAULT_OPTIONS);
  if (result.ok) throw new Error(`${address} was accepted`);
  return result.reason;
}

describe('provider table', () => {
  it('lists each domain once, in lowercase', () => {
    const domains = PROVIDERS.flatMap((provider) => provider.domains);
    expect(new Set(domains).size).toBe(domains.length);
    for (const domain of domains) expect(domain).toBe(domain.toLowerCase());
  });

  it('finds providers by domain', () => {
    expect(providerFor('gmail.com')?.name).toBe('Gmail');
    expect(providerFor('hotmail.com')?.name).toBe('Outlook.com');
    expect(providerFor('example.com')).toBeUndefined();
  });
});

describe('always-on rules', () => {
  it('lowercases the domain', () => {
    expect(normalizeAddress('Someone@Example.COM', { ...NONE })).toEqual({
      ok: true,
      normalized: 'Someone@example.com',
      provider: undefined,
      changes: ['domain lowercased'],
    });
  });

  it('trims the entry', () => {
    expect(normalizeAll('   someone@example.com \t', NONE).addresses).toEqual(['someone@example.com']);
  });

  it('leaves an address that is already canonical unchanged', () => {
    const result = normalizeAddress('someone@example.com', DEFAULT_OPTIONS);
    expect(result).toEqual({ ok: true, normalized: 'someone@example.com', provider: undefined, changes: [] });
  });

  it('writes a quoted local part without quotes when it needs none', () => {
    expect(norm('"someone"@example.com')).toBe('someone@example.com');
    expect(norm('"some one"@example.com')).toBe('"some one"@example.com');
    expect(norm('"a\\"b"@example.com')).toBe('"a\\"b"@example.com');
  });
});

describe('lowercase local part', () => {
  it('is on by default', () => {
    expect(norm('Some.One@example.com')).toBe('some.one@example.com');
  });

  it('can be turned off', () => {
    expect(norm('Some.One@example.com', { lowercaseLocal: false })).toBe('Some.One@example.com');
  });
});

describe('sub-address tags', () => {
  it('removes +tag at Gmail', () => {
    expect(norm('someone.example+news@gmail.com', { gmailDots: false })).toBe('someone.example@gmail.com');
  });

  it('removes +tag at Outlook.com, Hotmail, Live and MSN', () => {
    for (const domain of ['outlook.com', 'hotmail.com', 'live.com', 'msn.com']) {
      expect(norm(`someone.example+shop@${domain}`)).toBe(`someone.example@${domain}`);
    }
  });

  it('removes +tag at iCloud, Fastmail and Proton', () => {
    for (const domain of ['icloud.com', 'me.com', 'mac.com', 'fastmail.com', 'fastmail.fm', 'proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me']) {
      expect(norm(`someone.example+shop@${domain}`, { protonSeparators: false })).toBe(`someone.example@${domain}`);
    }
  });

  it('removes -keyword at Yahoo, and leaves a + alone there', () => {
    expect(norm('nickname-shop@yahoo.com')).toBe('nickname@yahoo.com');
    expect(norm('nickname+shop@yahoo.com')).toBe('nickname+shop@yahoo.com');
  });

  it('does not remove - at other providers', () => {
    expect(norm('some-one+x@outlook.com')).toBe('some-one@outlook.com');
  });

  it('removes from the first separator on', () => {
    expect(norm('someone+a+b@fastmail.com')).toBe('someone@fastmail.com');
  });

  it('keeps an address that would have nothing left', () => {
    expect(norm('+tag@gmail.com')).toBe('+tag@gmail.com');
  });

  it('leaves unknown domains alone unless asked', () => {
    expect(norm('someone+tag@example.com')).toBe('someone+tag@example.com');
    expect(norm('someone+tag@example.com', { tagsForAllDomains: true })).toBe('someone@example.com');
    expect(norm('some-one-tag@example.org', { tagsForAllDomains: true })).toBe('some-one-tag@example.org');
  });

  it('can be turned off', () => {
    expect(norm('someone+tag@outlook.com', { removeTags: false })).toBe('someone+tag@outlook.com');
    expect(norm('someone+tag@example.com', { removeTags: false, tagsForAllDomains: true })).toBe('someone+tag@example.com');
  });

  it('leaves quoted local parts alone', () => {
    expect(norm('"some one+tag"@gmail.com')).toBe('"some one+tag"@gmail.com');
  });

  it('says what changed and which provider applied', () => {
    expect(normalizeAddress('Someone+news@Outlook.com', DEFAULT_OPTIONS)).toMatchObject({
      ok: true,
      normalized: 'someone@outlook.com',
      provider: { name: 'Outlook.com' },
      changes: ['domain lowercased', '+tag removed', 'local part lowercased'],
    });
  });
});

describe('Gmail dots', () => {
  it('removes dots at Gmail only', () => {
    expect(norm('some.one.example@gmail.com')).toBe('someoneexample@gmail.com');
    expect(norm('some.one.example@outlook.com')).toBe('some.one.example@outlook.com');
    expect(norm('some.one.example@example.com')).toBe('some.one.example@example.com');
  });

  it('can be turned off', () => {
    expect(norm('some.one@gmail.com', { gmailDots: false })).toBe('some.one@gmail.com');
  });

  it('applies with the tag removed', () => {
    expect(norm('Some.One+Promo@GMAIL.com')).toBe('someone@gmail.com');
  });
});

describe('Proton user names', () => {
  const PROTON = ['proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me'];

  it('removes each of . _ and -', () => {
    expect(norm('some.one@proton.me')).toBe('someone@proton.me');
    expect(norm('some_one@proton.me')).toBe('someone@proton.me');
    expect(norm('some-one@proton.me')).toBe('someone@proton.me');
    expect(norm('s.o_m-e.o_n-e@proton.me')).toBe('someone@proton.me');
  });

  it('applies at every Proton domain', () => {
    for (const domain of PROTON) expect(norm(`Some.One_Ex-ample@${domain}`)).toBe(`someoneexample@${domain}`);
  });

  it('applies with the +tag removed, including separators inside the tag', () => {
    expect(norm('some.one+news@proton.me')).toBe('someone@proton.me');
    expect(norm('some_one+my-list.a@pm.me')).toBe('someone@pm.me');
    expect(norm('some-one+tag@protonmail.ch', { removeTags: false })).toBe('someone+tag@protonmail.ch');
  });

  it('leaves custom domains and other providers alone', () => {
    expect(norm('some.one_ex-ample@example.com')).toBe('some.one_ex-ample@example.com');
    expect(norm('some.one_ex-ample@proton.example')).toBe('some.one_ex-ample@proton.example');
    expect(norm('some_one-ex@gmail.com')).toBe('some_one-ex@gmail.com');
    expect(norm('some.one_ex-ample@fastmail.com')).toBe('some.one_ex-ample@fastmail.com');
  });

  it('is separate from the Gmail switch, and can be turned off', () => {
    expect(norm('some.one@proton.me', { gmailDots: false })).toBe('someone@proton.me');
    expect(norm('some.one@gmail.com', { protonSeparators: false })).toBe('someone@gmail.com');
    for (const domain of PROTON) {
      expect(norm(`some.one_ex-ample@${domain}`, { protonSeparators: false })).toBe(`some.one_ex-ample@${domain}`);
    }
  });

  it('keeps a user name that would have nothing left', () => {
    expect(norm('-_-@proton.me')).toBe('-_-@proton.me');
  });

  it('says which characters were removed', () => {
    expect(normalizeAddress('some.one+x@proton.me', DEFAULT_OPTIONS)).toMatchObject({
      ok: true,
      provider: { name: 'Proton Mail' },
      changes: ['+tag removed', 'dots removed'],
    });
    expect(normalizeAddress('so_me-one.x@pm.me', DEFAULT_OPTIONS)).toMatchObject({
      changes: ['dots, underscores and hyphens removed'],
    });
    expect(normalizeAddress('so_me-one@pm.me', DEFAULT_OPTIONS)).toMatchObject({
      changes: ['underscores and hyphens removed'],
    });
  });

  it('de-duplicates variants of one user name', () => {
    const result = normalizeAll(
      'Some.One@proton.me\nsome_one+shop@proton.me\nsome-one@proton.me\nsomeone@proton.me\nsome.one@pm.me',
      DEFAULT_OPTIONS,
    );
    expect(result.addresses).toEqual(['someone@proton.me', 'someone@pm.me']);
    expect(result.duplicates).toBe(3);
  });
});

describe('googlemail.com', () => {
  it('becomes gmail.com, with the Gmail rules', () => {
    expect(norm('some.one+tag@googlemail.com')).toBe('someone@gmail.com');
  });

  it('can be kept, still with the Gmail rules', () => {
    expect(norm('some.one+tag@googlemail.com', { googlemail: false })).toBe('someone@googlemail.com');
  });
});

describe('internationalized domains', () => {
  it('are written in ASCII by default', () => {
    expect(norm('someone@b\u00fccher.example')).toBe('someone@xn--bcher-kva.example');
    expect(norm('someone@B\u00dcCHER.example')).toBe('someone@xn--bcher-kva.example');
  });

  it('are kept in lowercase Unicode when asked', () => {
    expect(norm('someone@B\u00dcCHER.example', { asciiDomain: false })).toBe('someone@b\u00fccher.example');
    expect(norm('someone@xn--bcher-kva.example', { asciiDomain: false })).toBe('someone@xn--bcher-kva.example');
  });

  it('compare equal in either form', () => {
    const result = normalizeAll('someone@b\u00fccher.example\nsomeone@XN--BCHER-KVA.example', DEFAULT_OPTIONS);
    expect(result.addresses).toEqual(['someone@xn--bcher-kva.example']);
    expect(result.duplicates).toBe(1);
  });

  it('say so in the changes', () => {
    expect(normalizeAddress('someone@\u65e5\u672c.example', DEFAULT_OPTIONS)).toMatchObject({
      changes: ['domain in ASCII (Punycode)'],
    });
  });
});

describe('splitEntries', () => {
  it('splits on lines, commas and semicolons', () => {
    expect(splitEntries('a@example.com, b@example.com;c@example.com\r\n\n d@example.com ')).toEqual([
      'a@example.com',
      'b@example.com',
      'c@example.com',
      'd@example.com',
    ]);
  });

  it('keeps commas inside quotes and angle brackets', () => {
    expect(splitEntries('"Doe, Jane" <jane@example.com>, "a,b"@example.org')).toEqual([
      '"Doe, Jane" <jane@example.com>',
      '"a,b"@example.org',
    ]);
  });

  it('ends an unclosed quote at the line break', () => {
    expect(splitEntries('"oops@example.com\nb@example.com')).toEqual(['"oops@example.com', 'b@example.com']);
  });
});

describe('splitNameAddress', () => {
  it('reads a bare address', () => {
    expect(splitNameAddress('someone@example.com')).toEqual({ ok: true, address: 'someone@example.com' });
  });

  it('reads Name <address>', () => {
    expect(splitNameAddress('Jane Doe <jane@example.com>')).toEqual({ ok: true, name: 'Jane Doe', address: 'jane@example.com' });
    expect(splitNameAddress('"Doe, \\"JD\\" Jane" < jane@example.com >')).toEqual({
      ok: true,
      name: 'Doe, "JD" Jane',
      address: 'jane@example.com',
    });
    expect(splitNameAddress('<jane@example.com>')).toEqual({ ok: true, address: 'jane@example.com' });
  });

  it('reports broken brackets', () => {
    expect(splitNameAddress('Jane <jane@example.com')).toEqual({ ok: false, reason: 'The < has no closing >.' });
    expect(splitNameAddress('Jane <jane@example.com> x')).toEqual({ ok: false, reason: 'There is text after the closing >.' });
    expect(splitNameAddress('jane@example.com>')).toEqual({ ok: false, reason: 'There is a > with no < before it.' });
  });
});

describe('normalizeAll', () => {
  const input = [
    'Jane Doe <Jane.Doe+news@Gmail.com>',
    'janedoe@gmail.com',
    'not an address',
    'someone@example.com',
    'JANE.DOE@googlemail.com',
  ].join('\n');

  it('normalizes, de-duplicates and reports each entry', () => {
    const result = normalizeAll(input, DEFAULT_OPTIONS);
    expect(result.addresses).toEqual(['janedoe@gmail.com', 'someone@example.com']);
    expect(result.invalid).toBe(1);
    expect(result.duplicates).toBe(2);
    expect(result.entries[0]).toMatchObject({ ok: true, name: 'Jane Doe', normalized: 'janedoe@gmail.com', provider: 'Gmail' });
    expect(result.entries[1]).toMatchObject({ ok: true, duplicateOf: 0 });
    expect(result.entries[2]).toEqual({ ok: false, input: 'not an address', reason: 'There is no @.' });
    expect(result.entries[4]).toMatchObject({ ok: true, duplicateOf: 0 });
  });

  it('keeps duplicates when asked', () => {
    const result = normalizeAll(input, { ...DEFAULT_OPTIONS, dedupe: false });
    expect(result.addresses).toEqual(['janedoe@gmail.com', 'janedoe@gmail.com', 'someone@example.com', 'janedoe@gmail.com']);
    expect(result.duplicates).toBe(2);
  });

  it('has nothing for empty input', () => {
    expect(normalizeAll(' \n , ; ', DEFAULT_OPTIONS)).toEqual({ entries: [], addresses: [], invalid: 0, duplicates: 0 });
  });

  it('reports broken brackets as invalid', () => {
    expect(normalizeAll('Jane <jane@example.com', DEFAULT_OPTIONS).entries).toEqual([
      { ok: false, input: 'Jane <jane@example.com', reason: 'The < has no closing >.' },
    ]);
  });
});

describe('syntax check', () => {
  it('accepts dot-atom and quoted local parts', () => {
    for (const address of [
      'someone@example.com',
      "o'brien@example.org",
      'a!#$%&*+-/=?^_`{|}~b@example.com',
      'some.one@sub.example.co.uk',
      '"some one"@example.com',
      '"a@b"@example.com',
      '"a\\\\b"@example.com',
      'x@xn--bcher-kva.example',
      'x@a-b.example',
    ]) {
      expect(parseAddress(address)).toMatchObject({ ok: true });
    }
  });

  it('gives a reason for each kind of invalid address', () => {
    expect(reason('')).toBe('The address is empty.');
    expect(reason('someone.example.com')).toBe('There is no @.');
    expect(reason('@example.com')).toBe('There is nothing before the @.');
    expect(reason('someone@')).toBe('There is nothing after the @.');
    expect(reason('a@b@example.com')).toBe('There is more than one @ outside quotes.');
    expect(reason('.someone@example.com')).toBe('The part before the @ starts with a dot.');
    expect(reason('someone.@example.com')).toBe('The part before the @ ends with a dot.');
    expect(reason('some..one@example.com')).toBe('The part before the @ has two dots in a row.');
    expect(reason('some one@example.com')).toBe('The part before the @ cannot contain a space unless it is in quotes.');
    expect(reason('some,one@example.com')).toBe('The part before the @ cannot contain "," unless it is in quotes.');
    expect(reason('someone(comment)@example.com')).toBe('Comments in parentheses are not supported.');
    expect(reason('someone@example.com(comment)')).toBe('Comments in parentheses are not supported.');
    expect(reason('j\u00f6rg@example.com')).toMatch(/not ASCII.*RFC 6531/);
    expect(reason('"unclosed@example.com')).toBe('The quoted part has no closing quote.');
    expect(reason('"a"b@example.com')).toBe('The closing quote must be followed by the @.');
    expect(reason('a"b"@example.com')).toBe('A quoted part before the @ must cover all of it.');
    expect(reason('someone@[192.0.2.1]')).toBe('Domain literals such as [192.0.2.1] are not supported.');
    expect(reason('someone@localhost')).toBe('The domain needs at least one dot, as in example.com.');
    expect(reason('someone@example..com')).toBe('The domain has two dots in a row.');
    expect(reason('someone@example.com.')).toBe('The domain ends with a dot.');
    expect(reason('someone@-example.com')).toBe('The domain label "-example" starts or ends with a hyphen.');
    expect(reason('someone@exa_mple.com')).toBe('The domain cannot contain "_".');
    expect(reason('someone@exa mple.com')).toBe('The domain cannot contain a space.');
    expect(reason('someone@192.0.2.1')).toMatch(/ends in a number/);
    expect(reason('someone@xn--zz.example')).toBe('The label "xn--zz" is not valid Punycode.');
  });

  it('checks the lengths of RFC 5321', () => {
    const local64 = 'a'.repeat(64);
    expect(parseAddress(`${local64}@example.com`)).toMatchObject({ ok: true });
    expect(reason(`${local64}a@example.com`)).toBe('The part before the @ is longer than 64 characters.');
    expect(reason(`someone@${'a'.repeat(64)}.example`)).toMatch(/longer than 63 characters/);
    const label = 'a'.repeat(63);
    const domain = `${label}.${label}.${label}.${'a'.repeat(57)}.com`;
    expect(domain.length).toBe(253);
    expect(reason(`someone@${domain}`)).toBe('The address is longer than 254 characters.');
    expect(reason(`someone@${domain}a`)).toBe('The domain is longer than 253 characters.');
  });
});

describe('formatLocal', () => {
  it('quotes only what needs it', () => {
    expect(formatLocal('some.one')).toBe('some.one');
    expect(formatLocal('some one')).toBe('"some one"');
    expect(formatLocal('a"b\\c')).toBe('"a\\"b\\\\c"');
    expect(formatLocal('.a')).toBe('".a"');
  });
});
