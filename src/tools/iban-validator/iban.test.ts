import { countryFormats } from './countries';
import { registryExamples } from './examples';
import { bbanKinds, checkDigitsFor, checkIban, mod97, normalizeIban, type Iban } from './iban';

function ibanOf(input: string): Iban {
  const result = checkIban(input);
  if (result.state !== 'valid') throw new Error(`Expected "${input}" to be valid, got: ${JSON.stringify(result)}`);
  return result.iban;
}

function errorOf(input: string): string {
  const result = checkIban(input);
  if (result.state !== 'invalid') throw new Error(`Expected "${input}" to be invalid, got: ${JSON.stringify(result)}`);
  return result.error;
}

describe('country formats', () => {
  it('has the 89 countries of the registry, each with its published example', () => {
    expect(Object.keys(countryFormats)).toHaveLength(89);
    expect(Object.keys(registryExamples)).toEqual(Object.keys(countryFormats));
  });

  it.each(Object.entries(registryExamples))('accepts the published example for %s', (code, example) => {
    const iban = ibanOf(example.iban);
    expect(iban.countryCode).toBe(code);
    expect(iban.electronic).toBe(example.iban);
    expect(example.iban).toHaveLength(example.length);
  });

  it.each(Object.entries(countryFormats))('has a well-formed entry for %s', (code, format) => {
    expect(format.bban).toMatch(/^(\d+![nac])+$/);
    expect(4 + bbanKinds(format.bban).length).toBe(registryExamples[code].length);
    const [first, last] = format.bank;
    expect(first).toBeGreaterThanOrEqual(1);
    expect(last).toBeGreaterThanOrEqual(first);
    if (format.branch) {
      expect(format.branch[0]).toBe(last + 1);
      expect(format.branch[1]).toBeGreaterThanOrEqual(format.branch[0]);
    }
    expect((format.branch ?? format.bank)[1]).toBeLessThan(bbanKinds(format.bban).length);
  });

  // The bank and branch identifiers that the registry prints next to its examples.
  it.each([
    ['AD', '0001', '2030'],
    ['AL', '212', '1100'],
    ['BG', 'BNBG', '9661'],
    ['BR', '99999A03', '00001'],
    ['CY', '002', '00128'],
    ['DE', '37040044', null],
    ['FI', '123', null],
    ['GB', 'NWBK', '601613'],
    ['GR', '011', '0125'],
    ['HN', 'CABF', null],
    ['IS', '01', '59'],
    ['IT', '05428', '11101'],
    ['JO', 'CBJO', '0010'],
    ['MT', 'MALT', '01100'],
    ['MU', 'BOMM01', '01'],
    ['PL', '10901014', null],
    ['PT', '0002', '0123'],
    ['RU', '044525225', '40817'],
    ['SC', 'SSCB11', '01'],
    ['SM', '03225', '09800'],
    ['XK', '12', '12'],
    ['YE', 'CBYE', '0001'],
  ])('finds the bank and branch in the example for %s', (code, bank, branch) => {
    const iban = ibanOf(registryExamples[code].iban);
    expect(iban.bank).toBe(bank);
    expect(iban.branch).toBe(branch);
  });
});

describe('bbanKinds', () => {
  it('spells out the registry notation', () => {
    expect(bbanKinds('2!a3!n1!c').join('')).toBe('aannnc');
    expect(bbanKinds('12!n')).toHaveLength(12);
  });
});

describe('mod97', () => {
  it('agrees with exact integer arithmetic for every example', () => {
    for (const { iban } of Object.values(registryExamples)) {
      const digits = [...iban].map((character) => parseInt(character, 36)).join('');
      expect(mod97(iban)).toBe(Number(BigInt(digits) % 97n));
    }
  });

  it('leaves 1 for an IBAN with its first four characters moved to the end', () => {
    expect(mod97('WEST12345698765432GB82')).toBe(1);
  });
});

describe('checkDigitsFor', () => {
  it('works out the published check digits, with a leading zero', () => {
    expect(checkDigitsFor('GB', 'WEST12345698765432')).toBe('82');
    expect(checkDigitsFor('CR', '015202001026284066')).toBe('05');
  });
});

describe('normalizeIban', () => {
  it('removes spaces, hyphens and dashes, and makes letters uppercase', () => {
    expect(normalizeIban(' gb82 west-1234 5698\t7654\n32 ')).toBe('GB82WEST12345698765432');
  });

  it('removes non-breaking and other spaces, dashes and invisible characters from pasted text', () => {
    // No-break space, figure space, narrow no-break space, zero width space, left-to-right mark, byte order mark,
    // soft hyphen, non-breaking hyphen and en dash.
    for (const code of [0xa0, 0x2007, 0x202f, 0x200b, 0x200e, 0xfeff, 0xad, 0x2011, 0x2013]) {
      expect(normalizeIban(['GB82', 'WEST', '1234'].join(String.fromCharCode(code)))).toBe('GB82WEST1234');
    }
  });

  it('leaves other letters alone', () => {
    // A dotless i, whose uppercase form is a plain I.
    const dotlessI = String.fromCharCode(0x131);
    expect(normalizeIban(dotlessI)).toBe(dotlessI);
  });
});

describe('checkIban', () => {
  it('takes a valid IBAN apart', () => {
    expect(checkIban('GB82 WEST 1234 5698 7654 32')).toEqual({
      state: 'valid',
      iban: {
        country: 'United Kingdom',
        countryCode: 'GB',
        checkDigits: '82',
        bban: 'WEST12345698765432',
        bank: 'WEST',
        branch: '123456',
        account: '98765432',
        electronic: 'GB82WEST12345698765432',
        grouped: 'GB82 WEST 1234 5698 7654 32',
      },
    });
  });

  it('accepts lowercase letters and hyphens', () => {
    expect(ibanOf('de89-3704-0044-0532-0130-00').electronic).toBe('DE89370400440532013000');
  });

  it('groups in fours without a space at the end', () => {
    expect(ibanOf('NO9386011117947').grouped).toBe('NO93 8601 1117 947');
    expect(ibanOf('BE68539007547034').grouped).toBe('BE68 5390 0754 7034');
  });

  it('has nothing to say about nothing', () => {
    expect(checkIban('')).toEqual({ state: 'empty' });
    expect(checkIban(' - ')).toEqual({ state: 'empty' });
  });

  it('is never invalid while a valid IBAN is being typed', () => {
    for (const { iban } of Object.values(registryExamples)) {
      for (let length = 1; length < iban.length; length++) {
        expect(checkIban(iban.slice(0, length)).state).toBe('incomplete');
      }
    }
  });

  it('counts the characters of an unfinished IBAN, and gives the length', () => {
    expect(checkIban('GB82 WEST 12')).toEqual({
      state: 'incomplete',
      progress: 'United Kingdom: 10 of 22 characters so far.',
      error: 'Too short: 10 characters. An IBAN starting with GB has 22.',
    });
  });

  it('rejects one that is too long, and gives the length', () => {
    expect(errorOf('GB82 WEST 1234 5698 7654 321')).toBe('Too long: 23 characters. An IBAN starting with GB has 22.');
  });

  it('rejects a country without a registered format', () => {
    expect(errorOf('US82 WEST')).toBe('Unknown country: no IBAN format is registered for the code US.');
    expect(errorOf('ZZ')).toMatch(/Unknown country/);
  });

  it('rejects text that does not start with a country code', () => {
    expect(errorOf('8')).toMatch(/starts with a two-letter country code/);
    expect(errorOf('G8')).toMatch(/starts with a two-letter country code/);
  });

  it('rejects letters among the check digits', () => {
    expect(errorOf('GB8W')).toMatch(/“W” does not belong here.*two check digits/);
  });

  it('rejects characters that no IBAN has, whole', () => {
    expect(errorOf('GB82 WEST 1234.5698')).toMatch(/^“\.” does not belong/);
    expect(errorOf(`GB82 ${String.fromCodePoint(0x1f600)}`)).toContain(`“${String.fromCodePoint(0x1f600)}”`);
    expect(errorOf(`GB82 W${String.fromCharCode(0xc9)}ST`)).toMatch(/does not belong in an IBAN/);
  });

  it('rejects a letter where the country has a digit, and the other way round', () => {
    expect(errorOf('DE89 3704 O')).toBe(
      '“O” does not belong as character 9, not counting spaces. An IBAN starting with DE has a digit there.',
    );
    expect(errorOf('GB82 W3ST')).toBe(
      '“3” does not belong as character 6, not counting spaces. An IBAN starting with GB has a letter there.',
    );
  });

  it('rejects wrong check digits, a wrong digit and two swapped digits', () => {
    expect(errorOf('GB83 WEST 1234 5698 7654 32')).toMatch(/^Wrong check digits/);
    expect(errorOf('GB82 WEST 1234 5698 7654 33')).toMatch(/^Wrong check digits/);
    expect(errorOf('GB82 WEST 1234 5698 7645 32')).toMatch(/^Wrong check digits/);
  });

  it('rejects check digits that are never issued, even when the remainder is right', () => {
    // Iraq's published example has 98, which leaves the same remainder as 01.
    expect(mod97('NBIQ850123456789012IQ01')).toBe(1);
    expect(errorOf('IQ01 NBIQ 8501 2345 6789 012')).toMatch(/^Wrong check digits/);
  });

  it('accepts letters in the bank identifier of Brazil, and the older form with digits only', () => {
    expect(ibanOf('BR66 9999 9A03 0000 1000 9795 493C 1').bank).toBe('99999A03');
    expect(ibanOf('BR18 0036 0305 0000 1000 9795 493C 1').bank).toBe('00360305');
  });
});
