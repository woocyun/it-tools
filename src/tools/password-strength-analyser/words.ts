import { ENGLISH_WORDLIST_RUNS } from '@/tools/bip39-generator/english-wordlist';
import { GROUPS } from '@/tools/emoji-picker/emoji-table';

/**
 * Everyday words that people build passwords from, for estimating a password made of words.
 *
 * Built on first use from data the app already ships, so it adds nothing to the download:
 * - the 2,048 words of the BIP39 English list (MIT License);
 * - the words in the English names and CLDR search keywords of every emoji (Unicode License v3),
 *   which cover everyday nouns, verbs, colors, animals, food, places and country names;
 * - the short list below, of workplace and computing words those two leave out.
 *
 * Plurals and other endings are handled by `wordBase`, so only base forms are listed. Names of people,
 * most places, other languages and slang are not covered.
 */
const EXTRA_WORDS = `
  account accounting admin administrator analytics apartment audit backup billing branch budget calendar
  client cloud company contract corporate customer dashboard database deadline default deploy desktop
  development device domain email employee engineering enterprise external finance firewall gaming guest
  hardware helpdesk homework inbox intern internal invoice july june laptop learning login logon manager
  management marketing may meeting monitor network office offline online partner passphrase password
  payroll plan planning portal printer product project quarterly receipt report reset revenue router sales
  saturday schedule secret server service software spreadsheet staff strategy summer support system tablet
  target team temp temporary thursday training update upgrade university user vacation website wednesday
  welcome winter wireless workshop
`;

/** Words shorter than this are left out: they turn up by chance inside random characters. */
export const MIN_WORD_LENGTH = 4;

let words: Set<string> | undefined;

function addWords(set: Set<string>, text: string) {
  for (const word of text.toLowerCase().split(/[^a-z]+/)) {
    if (word.length >= MIN_WORD_LENGTH) set.add(word);
  }
}

/** The bundled everyday words, lowercase, built on first use. */
export function everydayWords(): ReadonlySet<string> {
  if (words) return words;
  const set = new Set<string>();
  addWords(set, ENGLISH_WORDLIST_RUNS.join(' '));
  for (const group of GROUPS) {
    for (const [, ...lines] of group.subgroups) {
      // "1F600 1 - grinning face|cheerful cheery happy ...": the name and keywords follow the third space.
      for (const line of lines) addWords(set, line.split(' ').slice(3).join(' '));
    }
  }
  addWords(set, EXTRA_WORDS);
  words = set;
  return set;
}

/** Endings tried on a word that is not in the list as it is, longest first, with what they replace. */
const ENDINGS: readonly [ending: string, replace: readonly string[]][] = [
  ['ing', ['', 'e']],
  ['ers', ['', 'e']],
  ['ies', ['y']],
  ['ied', ['y']],
  ['est', ['', 'e']],
  ['ed', ['', 'e']],
  ['er', ['', 'e']],
  ['es', ['']],
  ['ly', ['']],
  ['s', ['']],
  ['y', ['', 'e']],
];

/** How many endings a guesser tries on each word. */
export const ENDING_GUESSES = ENDINGS.length + 1;

/**
 * The listed word a lowercase word is, or is built from with a common ending: `marketing` is `market`, `budgets`
 * is `budget`. `undefined` when it is neither. `ending` is true when an ending was taken off.
 */
export function wordBase(word: string): { base: string; ending: boolean } | undefined {
  const list = everydayWords();
  if (list.has(word)) return { base: word, ending: false };
  for (const [ending, replacements] of ENDINGS) {
    if (!word.endsWith(ending)) continue;
    const stem = word.slice(0, -ending.length);
    for (const replacement of replacements) {
      const base = stem + replacement;
      if (base.length >= MIN_WORD_LENGTH - 1 && list.has(base)) return { base, ending: true };
    }
    // A doubled last letter before the ending: `planning`, `budgetted`.
    if (stem.length > 3 && stem[stem.length - 1] === stem[stem.length - 2] && list.has(stem.slice(0, -1))) {
      return { base: stem.slice(0, -1), ending: true };
    }
  }
  return undefined;
}
