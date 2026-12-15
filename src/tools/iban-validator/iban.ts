import { countryFormats, type CountryFormat, type Range } from './countries';

export type Iban = {
  /** Country name. */
  country: string;
  countryCode: string;
  checkDigits: string;
  /** Everything after the check digits. */
  bban: string;
  bank: string;
  /** `null` where the country's format defines no branch identifier. */
  branch: string | null;
  /** What follows the bank and branch. In some countries this includes national check digits. */
  account: string;
  /** Without spaces, as computers exchange it. */
  electronic: string;
  /** In groups of four, as it is printed. */
  grouped: string;
};

export type IbanResult =
  | { state: 'empty' }
  /** Right so far, but too short. `progress` suits someone still typing, and `error` someone who has finished. */
  | { state: 'incomplete'; progress: string; error: string }
  | { state: 'invalid'; error: string }
  | { state: 'valid'; iban: Iban };

type CharacterKind = 'n' | 'a' | 'c';

const ALLOWED: Record<CharacterKind, RegExp> = { n: /^[0-9]$/, a: /^[A-Z]$/, c: /^[A-Z0-9]$/ };
const EXPECTED: Record<CharacterKind, string> = { n: 'a digit', a: 'a letter', c: 'a letter or digit' };

const START = 'An IBAN starts with a two-letter country code, such as GB.';

/**
 * Takes out what people and documents put between the characters of an IBAN, and makes it uppercase.
 *
 * That is every kind of space, including non-breaking ones, every kind of hyphen and dash, and the invisible formatting
 * characters that can come along with copied text.
 */
export function normalizeIban(text: string): string {
  // Only a to z: `toUpperCase` would also turn some other letters into ones that are allowed.
  return text.replace(/[\s\p{Pd}\p{Cf}]/gu, '').replace(/[a-z]/g, (letter) => letter.toUpperCase());
}

/** The kind of each character of a BBAN, from the registry's notation: `2!a3!n` gives `a a n n n`. */
export function bbanKinds(structure: string): CharacterKind[] {
  return [...structure.matchAll(/(\d+)!([nac])/g)].flatMap(([, length, kind]) =>
    Array<CharacterKind>(Number(length)).fill(kind as CharacterKind),
  );
}

/**
 * Remainder after dividing by 97, with letters read as 10 to 35 (ISO 7064). The number has up to 60 digits, too many for
 * a `number`, so it is divided one character at a time and never grows past a few thousand.
 */
export function mod97(text: string): number {
  let remainder = 0;
  for (const character of text) {
    const value = parseInt(character, 36);
    remainder = (remainder * (value > 9 ? 100 : 10) + value) % 97;
  }
  return remainder;
}

/**
 * The check digits that belong to a country code and BBAN, from 02 to 98.
 *
 * Comparing with these is stricter than checking that the whole IBAN leaves a remainder of 1: 00, 01 and 99 can also do
 * that, but are never the right check digits.
 */
export function checkDigitsFor(countryCode: string, bban: string): string {
  return String(98 - mod97(`${bban}${countryCode}00`)).padStart(2, '0');
}

function slice(bban: string, [first, last]: Range): string {
  return bban.slice(first - 1, last);
}

function describe(text: string, format: CountryFormat): Iban {
  const bban = text.slice(4);
  return {
    country: format.name,
    countryCode: text.slice(0, 2),
    checkDigits: text.slice(2, 4),
    bban,
    bank: slice(bban, format.bank),
    branch: format.branch ? slice(bban, format.branch) : null,
    account: bban.slice((format.branch ?? format.bank)[1]),
    electronic: text,
    grouped: text.replace(/(.{4})(?=.)/g, '$1 '),
  };
}

/**
 * Checks an IBAN against ISO 13616 and the format of its country, and takes it apart.
 *
 * The first problem from the left is reported, so a mistake shows up as soon as it is typed. An IBAN with no mistake yet
 * that is only too short is incomplete and not invalid.
 *
 * A valid IBAN is well formed. Whether the account exists cannot be told from it.
 */
export function checkIban(input: string): IbanResult {
  const text = normalizeIban(input);
  if (text === '') return { state: 'empty' };

  const foreign = /[^A-Z0-9]/u.exec(text);
  if (foreign) {
    return { state: 'invalid', error: `“${foreign[0]}” does not belong in an IBAN, which has only the letters A to Z and digits.` };
  }

  if (!/^[A-Z]{1,2}$/.test(text.slice(0, 2))) return { state: 'invalid', error: START };
  if (text.length === 1) return { state: 'incomplete', progress: START, error: START };

  const countryCode = text.slice(0, 2);
  // Not a plain lookup: an object also answers to names it inherits.
  const format = Object.hasOwn(countryFormats, countryCode) ? countryFormats[countryCode] : undefined;
  if (!format) {
    return { state: 'invalid', error: `Unknown country: no IBAN format is registered for the code ${countryCode}.` };
  }

  const wrongCheckDigit = /[A-Z]/.exec(text.slice(2, 4));
  if (wrongCheckDigit) {
    return {
      state: 'invalid',
      error: `“${wrongCheckDigit[0]}” does not belong here. The country code is followed by two check digits.`,
    };
  }

  const kinds = bbanKinds(format.bban);
  const bban = text.slice(4);
  const wrong = kinds.findIndex((kind, index) => index < bban.length && !ALLOWED[kind].test(bban[index]));
  if (wrong !== -1) {
    return {
      state: 'invalid',
      error: `“${bban[wrong]}” does not belong as character ${wrong + 5}, not counting spaces. An IBAN starting with ${countryCode} has ${EXPECTED[kinds[wrong]]} there.`,
    };
  }

  const length = 4 + kinds.length;
  const expected = `An IBAN starting with ${countryCode} has ${length}.`;
  if (text.length > length) {
    return { state: 'invalid', error: `Too long: ${text.length} characters. ${expected}` };
  }
  if (text.length < length) {
    return {
      state: 'incomplete',
      progress: `${format.name}: ${text.length} of ${length} characters so far.`,
      error: `Too short: ${text.length} characters. ${expected}`,
    };
  }

  if (text.slice(2, 4) !== checkDigitsFor(countryCode, bban)) {
    return {
      state: 'invalid',
      error: 'Wrong check digits: they do not match the rest, so at least one character is wrong or out of place.',
    };
  }

  return { state: 'valid', iban: describe(text, format) };
}
