/**
 * Facts about single code points that the JavaScript engine can give without
 * a data table of its own: the general category and the script, both found
 * with Unicode property escapes (`\p{...}`) in regular expressions.
 *
 * Character names and Unicode blocks are not here: both would need tables
 * built into the app, and names alone run to more than a megabyte.
 */

/** The 30 general categories, by their two-letter code. */
export const GENERAL_CATEGORIES = {
  Lu: 'Uppercase letter',
  Ll: 'Lowercase letter',
  Lt: 'Titlecase letter',
  Lm: 'Modifier letter',
  Lo: 'Other letter',
  Mn: 'Nonspacing mark',
  Mc: 'Spacing mark',
  Me: 'Enclosing mark',
  Nd: 'Decimal number',
  Nl: 'Letter number',
  No: 'Other number',
  Pc: 'Connector punctuation',
  Pd: 'Dash punctuation',
  Ps: 'Open punctuation',
  Pe: 'Close punctuation',
  Pi: 'Initial punctuation',
  Pf: 'Final punctuation',
  Po: 'Other punctuation',
  Sm: 'Math symbol',
  Sc: 'Currency symbol',
  Sk: 'Modifier symbol',
  So: 'Other symbol',
  Zs: 'Space separator',
  Zl: 'Line separator',
  Zp: 'Paragraph separator',
  Cc: 'Control',
  Cf: 'Format',
  Cs: 'Surrogate',
  Co: 'Private use',
  Cn: 'Unassigned',
} as const;

export type GeneralCategory = keyof typeof GENERAL_CATEGORIES;

const CATEGORY_TESTS = (Object.keys(GENERAL_CATEGORIES) as GeneralCategory[]).map(
  (code) => [code, new RegExp(`^\\p{${code}}$`, 'u')] as const,
);

/** The general category of a code point, such as `Lu` for "A". */
export function generalCategory(code: number): GeneralCategory {
  // A lone surrogate cannot be tested as a code point with the u flag.
  if (code >= 0xd800 && code <= 0xdfff) return 'Cs';
  const char = String.fromCodePoint(code);
  for (const [category, test] of CATEGORY_TESTS) if (test.test(char)) return category;
  return 'Cn';
}

/**
 * Scripts with characters in current Unicode, by their property value. Common
 * (punctuation, digits, symbols shared by scripts) and Inherited (marks that
 * take the script of the letter they follow) come first.
 */
export const SCRIPTS = [
  'Common', 'Inherited', 'Latin', 'Greek', 'Cyrillic', 'Armenian', 'Hebrew', 'Arabic', 'Syriac', 'Thaana',
  'Nko', 'Samaritan', 'Mandaic', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu',
  'Kannada', 'Malayalam', 'Sinhala', 'Thai', 'Lao', 'Tibetan', 'Myanmar', 'Georgian', 'Hangul', 'Ethiopic',
  'Cherokee', 'Canadian_Aboriginal', 'Ogham', 'Runic', 'Tagalog', 'Hanunoo', 'Buhid', 'Tagbanwa', 'Khmer',
  'Mongolian', 'Limbu', 'Tai_Le', 'New_Tai_Lue', 'Buginese', 'Tai_Tham', 'Balinese', 'Sundanese', 'Batak',
  'Lepcha', 'Ol_Chiki', 'Glagolitic', 'Tifinagh', 'Hiragana', 'Katakana', 'Bopomofo', 'Han', 'Yi', 'Lisu',
  'Vai', 'Bamum', 'Syloti_Nagri', 'Phags_Pa', 'Saurashtra', 'Kayah_Li', 'Rejang', 'Javanese', 'Cham',
  'Tai_Viet', 'Meetei_Mayek', 'Linear_B', 'Lycian', 'Carian', 'Old_Italic', 'Gothic', 'Old_Permic', 'Ugaritic',
  'Old_Persian', 'Deseret', 'Shavian', 'Osmanya', 'Osage', 'Elbasan', 'Caucasian_Albanian', 'Vithkuqi',
  'Linear_A', 'Cypriot', 'Imperial_Aramaic', 'Palmyrene', 'Nabataean', 'Hatran', 'Phoenician', 'Lydian',
  'Meroitic_Hieroglyphs', 'Meroitic_Cursive', 'Kharoshthi', 'Old_South_Arabian', 'Old_North_Arabian',
  'Manichaean', 'Avestan', 'Inscriptional_Parthian', 'Inscriptional_Pahlavi', 'Psalter_Pahlavi', 'Old_Turkic',
  'Old_Hungarian', 'Hanifi_Rohingya', 'Yezidi', 'Old_Sogdian', 'Sogdian', 'Old_Uyghur', 'Chorasmian', 'Elymaic',
  'Brahmi', 'Kaithi', 'Sora_Sompeng', 'Chakma', 'Mahajani', 'Sharada', 'Khojki', 'Multani', 'Khudawadi',
  'Grantha', 'Newa', 'Tirhuta', 'Siddham', 'Modi', 'Takri', 'Ahom', 'Dogra', 'Warang_Citi', 'Dives_Akuru',
  'Nandinagari', 'Zanabazar_Square', 'Soyombo', 'Pau_Cin_Hau', 'Bhaiksuki', 'Marchen', 'Masaram_Gondi',
  'Gunjala_Gondi', 'Makasar', 'Kawi', 'Cuneiform', 'Cypro_Minoan', 'Egyptian_Hieroglyphs', 'Anatolian_Hieroglyphs',
  'Mro', 'Tangsa', 'Bassa_Vah', 'Pahawh_Hmong', 'Medefaidrin', 'Miao', 'Tangut', 'Nushu', 'Khitan_Small_Script',
  'Duployan', 'SignWriting', 'Nyiakeng_Puachue_Hmong', 'Toto', 'Wancho', 'Nag_Mundari', 'Mende_Kikakui', 'Adlam',
  'Braille', 'Coptic',
] as const;

/** Script property values whose names read better with spaces or other changes. */
const SCRIPT_LABELS: Readonly<Record<string, string>> = {
  Nko: "N'Ko",
  Phags_Pa: "Phags-pa",
  Canadian_Aboriginal: 'Canadian Syllabics',
  SignWriting: 'SignWriting',
};

/**
 * Tests for each script. A script the engine does not know, because its
 * Unicode data is older, is left out, and so is every script if the engine
 * does not support the Script property at all.
 */
const SCRIPT_TESTS: (readonly [string, RegExp])[] = SCRIPTS.flatMap((script) => {
  try {
    return [[script, new RegExp(`^\\p{Script=${script}}$`, 'u')] as const];
  } catch {
    return [];
  }
});

/**
 * The script of a code point, for display, such as "Latin", "Common" or
 * "Old Italic"; `undefined` for unassigned code points, surrogates, scripts
 * newer than the list, or an engine without the Script property.
 */
export function scriptName(code: number): string | undefined {
  if (code >= 0xd800 && code <= 0xdfff) return undefined;
  const char = String.fromCodePoint(code);
  for (const [script, test] of SCRIPT_TESTS) {
    if (test.test(char)) return SCRIPT_LABELS[script] ?? script.replace(/_/g, ' ');
  }
  return undefined;
}

/** A code point's UTF-16 code units in hex, such as `D83D DE00`. */
export function utf16Units(code: number): string {
  if (code <= 0xffff) return code.toString(16).toUpperCase().padStart(4, '0');
  const offset = code - 0x10000;
  const high = 0xd800 + (offset >> 10);
  const low = 0xdc00 + (offset & 0x3ff);
  return `${high.toString(16).toUpperCase()} ${low.toString(16).toUpperCase()}`;
}
