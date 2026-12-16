import type * as PhoneLib from 'libphonenumber-js/max';

import { regionNames } from './regions';

export type CountryCode = PhoneLib.CountryCode;
type NumberType = PhoneLib.NumberType;
type PhoneNumber = PhoneLib.PhoneNumber;

let lib: typeof PhoneLib | undefined;

/**
 * libphonenumber-js with its "max" metadata, loaded on first use so that the metadata is not read at app start. The
 * "max" set is the smallest bundled one that has the number type patterns, which both the type and full validity
 * need: with "min" every number of a possible length would count as valid.
 */
function phoneLib(): typeof PhoneLib {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  lib ??= require('libphonenumber-js/max') as typeof PhoneLib;
  return lib;
}

export type Region = {
  code: CountryCode;
  name: string;
  /** Without the plus sign, such as `44`. */
  callingCode: string;
  flag: string;
};

/** The flag emoji of a region code, made of two regional indicator symbols. */
export function flagEmoji(code: string): string {
  const base = 0x1f1e6 - 'A'.charCodeAt(0);
  return String.fromCodePoint(base + code.charCodeAt(0), base + code.charCodeAt(1));
}

export function regionName(code: string): string {
  return regionNames[code] ?? code;
}

let regionList: readonly Region[] | undefined;

/** Every region the metadata knows, sorted by name. */
export function regions(): readonly Region[] {
  if (!regionList) {
    const { getCountries, getCountryCallingCode } = phoneLib();
    regionList = getCountries()
      .map((code) => ({
        code,
        name: regionName(code),
        callingCode: getCountryCallingCode(code),
        flag: flagEmoji(code),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }
  return regionList;
}

export function findRegion(code: string): Region | undefined {
  return regions().find((region) => region.code === code);
}

/** Regions whose name, code or calling code matches the search text. */
export function searchRegions(query: string): readonly Region[] {
  const text = query.trim().toLowerCase();
  if (text === '') return regions();
  const digits = text.replace(/^\+/, '');
  if (/^\d+$/.test(digits)) return regions().filter((region) => region.callingCode.startsWith(digits));
  const folded = fold(text);
  return regions().filter(
    (region) => region.code.toLowerCase() === text || fold(region.name.toLowerCase()).includes(folded),
  );
}

/** Drops accents, so that "cote" finds Cote d'Ivoire. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036F]/g, '');
}

const FALLBACK_REGION: CountryCode = 'US';

/**
 * The region of a locale tag such as `en-GB` or `zh-Hant-TW`, if the metadata knows it, else the United States: the
 * default country should be where the phone is, which the locale's region usually is.
 */
export function regionFromLocale(locale: string | undefined): CountryCode {
  const region = locale
    ?.split(/[-_]/)
    .slice(1)
    .find((part) => /^[A-Za-z]{2}$/.test(part))
    ?.toUpperCase();
  return region && phoneLib().isSupportedCountry(region) ? region : FALLBACK_REGION;
}

export function deviceRegion(): CountryCode {
  let locale: string | undefined;
  try {
    locale = Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    locale = undefined;
  }
  return regionFromLocale(locale);
}

const TYPE_LABELS: Record<NumberType & string, string> = {
  MOBILE: 'Mobile',
  FIXED_LINE: 'Fixed line',
  FIXED_LINE_OR_MOBILE: 'Fixed line or mobile',
  TOLL_FREE: 'Toll-free',
  PREMIUM_RATE: 'Premium rate',
  SHARED_COST: 'Shared cost',
  VOIP: 'VoIP',
  PERSONAL_NUMBER: 'Personal number',
  PAGER: 'Pager',
  UAN: 'Universal access number',
  VOICEMAIL: 'Voicemail',
};

export type PhoneDetails = {
  /** Whether the number has a length its country uses. */
  possible: boolean;
  /** Whether the number is in a range its country assigns. */
  valid: boolean;
  /** Region code, or null when the number matches no single region (non-geographic codes, or an invalid number). */
  region: CountryCode | null;
  /** Where the number belongs, in words. */
  regionLabel: string;
  /** With the plus sign, such as `+44`. */
  callingCode: string;
  nationalNumber: string;
  /** Null when the metadata cannot tell, which is always so for numbers that are not valid. */
  type: string | null;
  extension: string | null;
  e164: string;
  international: string;
  national: string;
  rfc3966: string;
  /** Set when a leading 00 or 011 was read as an international prefix. */
  internationalPrefix: '00' | '011' | null;
};

type LengthProblem = 'TOO_SHORT' | 'TOO_LONG' | 'INVALID_LENGTH' | 'INVALID_COUNTRY' | 'NOT_A_NUMBER';

export type PhoneResult =
  | { state: 'empty' }
  /** Too short so far: a message for while typing, and one for when the user is done. */
  | { state: 'incomplete'; progress: string; error: string }
  | { state: 'invalid'; error: string }
  | { state: 'parsed'; details: PhoneDetails };

function describeRegions(callingCode: string): string {
  const shared = phoneLib()
    .getCountries()
    .filter((code) => phoneLib().getCountryCallingCode(code) === callingCode);
  if (shared.length === 0) return 'Non-geographic';
  if (shared.length === 1) return regionName(shared[0]);
  if (shared.length <= 4) {
    const names = shared.map(regionName);
    return `Not matched: ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
  }
  return `Not matched: +${callingCode} is shared by ${shared.length} regions`;
}

function details(number: PhoneNumber, internationalPrefix: PhoneDetails['internationalPrefix']): PhoneDetails {
  const type = number.getType();
  const region = number.country ?? null;
  return {
    possible: number.isPossible(),
    valid: number.isValid(),
    region,
    regionLabel: region ? regionName(region) : describeRegions(number.countryCallingCode),
    callingCode: `+${number.countryCallingCode}`,
    nationalNumber: number.nationalNumber,
    type: type ? TYPE_LABELS[type] : null,
    extension: number.ext ?? null,
    e164: number.number,
    international: number.formatInternational(),
    national: number.formatNational(),
    rfc3966: number.getURI(),
    internationalPrefix,
  };
}

type Attempt = { number: PhoneNumber | null; problem: LengthProblem | null };

function attempt(text: string, defaultCountry: CountryCode): Attempt {
  const { parsePhoneNumberWithError, validatePhoneNumberLength } = phoneLib();
  let number: PhoneNumber | null = null;
  try {
    number = parsePhoneNumberWithError(text, { defaultCountry });
  } catch {
    number = null;
  }
  const problem = (validatePhoneNumberLength(text, defaultCountry) ?? null) as LengthProblem | null;
  return { number, problem: problem ?? (number ? null : 'NOT_A_NUMBER') };
}

/** How good an attempt is, to choose between reading 00 or 011 as a prefix or not. */
function score({ number, problem }: Attempt): number {
  if (!number || problem) return 0;
  return number.isValid() ? 2 : 1;
}

/**
 * The library reads the default country's own international prefix (00 in most of the world, 011 in North America).
 * People also write the other one, as on business cards: when the number makes more sense with 00 or 011 read as a
 * plus sign, read it that way.
 */
function withInternationalPrefix(text: string, defaultCountry: CountryCode): { found: Attempt; prefix: PhoneDetails['internationalPrefix'] } {
  const plain = attempt(text, defaultCountry);
  const match = /^[\s(]*(00|011)[\s.\-)]*(?=\d)/.exec(text);
  if (!match || score(plain) === 2) return { found: plain, prefix: null };
  const prefixed = attempt(`+${text.slice(match[0].length)}`, defaultCountry);
  if (score(prefixed) > score(plain)) return { found: prefixed, prefix: match[1] as '00' | '011' };
  return { found: plain, prefix: null };
}

function wherePhrase(text: string, defaultCountry: CountryCode, number: PhoneNumber | null): string {
  if (number) {
    const region = number.country;
    return region ? regionName(region) : `+${number.countryCallingCode}`;
  }
  const code = /^\s*\+\s*(\d{1,3})/.exec(text)?.[1];
  return code && text.trim().startsWith('+') ? `+${code}` : regionName(defaultCountry);
}

/**
 * Parses a phone number as typed. Spaces, dashes, dots and brackets are ignored; a number without a plus sign is read
 * as a number of `defaultCountry`, written as people dial it there (with its trunk prefix, such as 0, or not).
 * Extensions can follow as `ext. 123`, `x123` or `#123`.
 */
export function parsePhone(input: string, defaultCountry: CountryCode): PhoneResult {
  const text = input.trim();
  if (text === '') return { state: 'empty' };
  if (/^\+[\s(]*$/.test(text)) {
    return {
      state: 'incomplete',
      progress: 'Type the country calling code after the plus sign.',
      error: 'A country calling code must follow the plus sign.',
    };
  }

  // The extension mark is typed before its digits, so on its own it is unfinished, not wrong.
  if (/[\d)]\s*(#|ext\.?|x)$/i.test(text)) {
    return {
      state: 'incomplete',
      progress: 'Type the digits of the extension.',
      error: 'The extension has no digits.',
    };
  }

  const { found, prefix } = withInternationalPrefix(text, defaultCountry);
  const { number, problem } = found;
  const where = wherePhrase(text, defaultCountry, number);

  switch (problem) {
    case 'TOO_SHORT':
      return {
        state: 'incomplete',
        progress: 'Keep typing: too short so far.',
        error: `Too short for a number in ${where}.`,
      };
    case 'TOO_LONG':
      return { state: 'invalid', error: `Too long for a number in ${where}.` };
    case 'INVALID_LENGTH':
      return { state: 'invalid', error: `No number in ${where} has this many digits.` };
    case 'INVALID_COUNTRY':
      return { state: 'invalid', error: `${where} is not a country calling code.` };
    case 'NOT_A_NUMBER':
      return {
        state: 'invalid',
        error: 'Not a phone number. Use digits, optionally with spaces, dashes, dots, brackets and a leading plus sign.',
      };
    case null:
      break;
  }
  if (!number) return { state: 'invalid', error: 'Not a phone number.' };
  return { state: 'parsed', details: details(number, prefix) };
}
