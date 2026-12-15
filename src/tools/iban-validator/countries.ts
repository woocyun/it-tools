/** A run of characters in the BBAN, counted from 1 with both ends included, as in the registry. */
export type Range = readonly [first: number, last: number];

export type CountryFormat = {
  name: string;
  /**
   * Structure of the BBAN, everything after the check digits, in the registry's notation: a length, `!` for "exactly",
   * and `n` for digits, `a` for letters or `c` for either.
   */
  bban: string;
  bank: Range;
  /** Left out where the registry gives no branch identifier. */
  branch?: Range;
};

/**
 * The IBAN format of every country in the SWIFT IBAN Registry, by country code. SWIFT keeps the registry as the
 * registration authority for ISO 13616.
 *
 * Transcribed from the registry document of Release 98 (July 2024) and brought up to Release 103 (September 2026).
 * SWIFT's site could not be read directly, so the changes since Release 98 come from published data taken from the later
 * releases, against which all the other entries were compared too:
 *
 * - Honduras was added.
 * - Brazil allows letters in the bank identifier (Resolution BCB 585 of August 2026).
 * - Jordan's bank and branch positions, and Poland's bank position, were corrected.
 *
 * To update it, compare with https://www.swift.com/standards/data-standards/iban-international-bank-account-number.
 */
export const countryFormats: Readonly<Record<string, CountryFormat>> = {
  AD: { name: 'Andorra', bban: '4!n4!n12!c', bank: [1, 4], branch: [5, 8] },
  AE: { name: 'United Arab Emirates', bban: '3!n16!n', bank: [1, 3] },
  AL: { name: 'Albania', bban: '8!n16!c', bank: [1, 3], branch: [4, 7] },
  AT: { name: 'Austria', bban: '5!n11!n', bank: [1, 5] },
  AZ: { name: 'Azerbaijan', bban: '4!a20!c', bank: [1, 4] },
  BA: { name: 'Bosnia and Herzegovina', bban: '3!n3!n8!n2!n', bank: [1, 3], branch: [4, 6] },
  BE: { name: 'Belgium', bban: '3!n7!n2!n', bank: [1, 3] },
  BG: { name: 'Bulgaria', bban: '4!a4!n2!n8!c', bank: [1, 4], branch: [5, 8] },
  BH: { name: 'Bahrain', bban: '4!a14!c', bank: [1, 4] },
  BI: { name: 'Burundi', bban: '5!n5!n11!n2!n', bank: [1, 5], branch: [6, 10] },
  BR: { name: 'Brazil', bban: '8!c5!n10!n1!c1!c', bank: [1, 8], branch: [9, 13] },
  BY: { name: 'Belarus', bban: '4!c4!n16!c', bank: [1, 4] },
  CH: { name: 'Switzerland', bban: '5!n12!c', bank: [1, 5] },
  CR: { name: 'Costa Rica', bban: '4!n14!n', bank: [1, 4] },
  CY: { name: 'Cyprus', bban: '3!n5!n16!c', bank: [1, 3], branch: [4, 8] },
  CZ: { name: 'Czechia', bban: '4!n6!n10!n', bank: [1, 4] },
  DE: { name: 'Germany', bban: '8!n10!n', bank: [1, 8] },
  DJ: { name: 'Djibouti', bban: '5!n5!n11!n2!n', bank: [1, 5], branch: [6, 10] },
  DK: { name: 'Denmark', bban: '4!n9!n1!n', bank: [1, 4] },
  DO: { name: 'Dominican Republic', bban: '4!c20!n', bank: [1, 4] },
  EE: { name: 'Estonia', bban: '2!n2!n11!n1!n', bank: [1, 2] },
  EG: { name: 'Egypt', bban: '4!n4!n17!n', bank: [1, 4], branch: [5, 8] },
  ES: { name: 'Spain', bban: '4!n4!n1!n1!n10!n', bank: [1, 4], branch: [5, 8] },
  FI: { name: 'Finland', bban: '3!n11!n', bank: [1, 3] },
  FK: { name: 'Falkland Islands', bban: '2!a12!n', bank: [1, 2] },
  FO: { name: 'Faroe Islands', bban: '4!n9!n1!n', bank: [1, 4] },
  FR: { name: 'France', bban: '5!n5!n11!c2!n', bank: [1, 5] },
  GB: { name: 'United Kingdom', bban: '4!a6!n8!n', bank: [1, 4], branch: [5, 10] },
  GE: { name: 'Georgia', bban: '2!a16!n', bank: [1, 2] },
  GI: { name: 'Gibraltar', bban: '4!a15!c', bank: [1, 4] },
  GL: { name: 'Greenland', bban: '4!n9!n1!n', bank: [1, 4] },
  GR: { name: 'Greece', bban: '3!n4!n16!c', bank: [1, 3], branch: [4, 7] },
  GT: { name: 'Guatemala', bban: '4!c20!c', bank: [1, 4] },
  HN: { name: 'Honduras', bban: '4!a20!n', bank: [1, 4] },
  HR: { name: 'Croatia', bban: '7!n10!n', bank: [1, 7] },
  HU: { name: 'Hungary', bban: '3!n4!n1!n15!n1!n', bank: [1, 3], branch: [4, 7] },
  IE: { name: 'Ireland', bban: '4!a6!n8!n', bank: [1, 4], branch: [5, 10] },
  IL: { name: 'Israel', bban: '3!n3!n13!n', bank: [1, 3], branch: [4, 6] },
  IQ: { name: 'Iraq', bban: '4!a3!n12!n', bank: [1, 4], branch: [5, 7] },
  IS: { name: 'Iceland', bban: '4!n2!n6!n10!n', bank: [1, 2], branch: [3, 4] },
  IT: { name: 'Italy', bban: '1!a5!n5!n12!c', bank: [2, 6], branch: [7, 11] },
  JO: { name: 'Jordan', bban: '4!a4!n18!c', bank: [1, 4], branch: [5, 8] },
  KW: { name: 'Kuwait', bban: '4!a22!c', bank: [1, 4] },
  KZ: { name: 'Kazakhstan', bban: '3!n13!c', bank: [1, 3] },
  LB: { name: 'Lebanon', bban: '4!n20!c', bank: [1, 4] },
  LC: { name: 'Saint Lucia', bban: '4!a24!c', bank: [1, 4] },
  LI: { name: 'Liechtenstein', bban: '5!n12!c', bank: [1, 5] },
  LT: { name: 'Lithuania', bban: '5!n11!n', bank: [1, 5] },
  LU: { name: 'Luxembourg', bban: '3!n13!c', bank: [1, 3] },
  LV: { name: 'Latvia', bban: '4!a13!c', bank: [1, 4] },
  LY: { name: 'Libya', bban: '3!n3!n15!n', bank: [1, 3], branch: [4, 6] },
  MC: { name: 'Monaco', bban: '5!n5!n11!c2!n', bank: [1, 5], branch: [6, 10] },
  MD: { name: 'Moldova', bban: '2!c18!c', bank: [1, 2] },
  ME: { name: 'Montenegro', bban: '3!n13!n2!n', bank: [1, 3] },
  MK: { name: 'North Macedonia', bban: '3!n10!c2!n', bank: [1, 3] },
  MN: { name: 'Mongolia', bban: '4!n12!n', bank: [1, 4] },
  MR: { name: 'Mauritania', bban: '5!n5!n11!n2!n', bank: [1, 5], branch: [6, 10] },
  MT: { name: 'Malta', bban: '4!a5!n18!c', bank: [1, 4], branch: [5, 9] },
  MU: { name: 'Mauritius', bban: '4!a2!n2!n12!n3!n3!a', bank: [1, 6], branch: [7, 8] },
  NI: { name: 'Nicaragua', bban: '4!a20!n', bank: [1, 4] },
  NL: { name: 'Netherlands', bban: '4!a10!n', bank: [1, 4] },
  NO: { name: 'Norway', bban: '4!n6!n1!n', bank: [1, 4] },
  OM: { name: 'Oman', bban: '3!n16!c', bank: [1, 3] },
  PK: { name: 'Pakistan', bban: '4!a16!c', bank: [1, 4] },
  PL: { name: 'Poland', bban: '8!n16!n', bank: [1, 8] },
  PS: { name: 'Palestine', bban: '4!a21!c', bank: [1, 4] },
  PT: { name: 'Portugal', bban: '4!n4!n11!n2!n', bank: [1, 4], branch: [5, 8] },
  QA: { name: 'Qatar', bban: '4!a21!c', bank: [1, 4] },
  RO: { name: 'Romania', bban: '4!a16!c', bank: [1, 4] },
  RS: { name: 'Serbia', bban: '3!n13!n2!n', bank: [1, 3] },
  RU: { name: 'Russia', bban: '9!n5!n15!c', bank: [1, 9], branch: [10, 14] },
  SA: { name: 'Saudi Arabia', bban: '2!n18!c', bank: [1, 2] },
  SC: { name: 'Seychelles', bban: '4!a2!n2!n16!n3!a', bank: [1, 6], branch: [7, 8] },
  SD: { name: 'Sudan', bban: '2!n12!n', bank: [1, 2] },
  SE: { name: 'Sweden', bban: '3!n16!n1!n', bank: [1, 3] },
  SI: { name: 'Slovenia', bban: '5!n8!n2!n', bank: [1, 5] },
  SK: { name: 'Slovakia', bban: '4!n6!n10!n', bank: [1, 4] },
  SM: { name: 'San Marino', bban: '1!a5!n5!n12!c', bank: [2, 6], branch: [7, 11] },
  SO: { name: 'Somalia', bban: '4!n3!n12!n', bank: [1, 4], branch: [5, 7] },
  ST: { name: 'São Tomé and Príncipe', bban: '8!n11!n2!n', bank: [1, 4], branch: [5, 8] },
  SV: { name: 'El Salvador', bban: '4!a20!n', bank: [1, 4] },
  TL: { name: 'Timor-Leste', bban: '3!n14!n2!n', bank: [1, 3] },
  TN: { name: 'Tunisia', bban: '2!n3!n13!n2!n', bank: [1, 2], branch: [3, 5] },
  TR: { name: 'Turkey', bban: '5!n1!n16!c', bank: [1, 5] },
  UA: { name: 'Ukraine', bban: '6!n19!c', bank: [1, 6] },
  VA: { name: 'Vatican City', bban: '3!n15!n', bank: [1, 3] },
  VG: { name: 'British Virgin Islands', bban: '4!a16!n', bank: [1, 4] },
  XK: { name: 'Kosovo', bban: '4!n10!n2!n', bank: [1, 2], branch: [3, 4] },
  YE: { name: 'Yemen', bban: '4!a4!n18!c', bank: [1, 4], branch: [5, 8] },
};
