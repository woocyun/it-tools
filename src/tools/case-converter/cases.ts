import { splitWords } from '@/text/words';

export type CaseId =
  | 'lower'
  | 'upper'
  | 'alternating'
  | 'inverted'
  | 'sentence'
  | 'title'
  | 'none'
  | 'camel'
  | 'pascal'
  | 'snake'
  | 'constant'
  | 'kebab'
  | 'cobol'
  | 'train'
  | 'dot'
  | 'path';

export type CaseResult = { id: CaseId; name: string; value: string };

/** Cases that change only the letters, leaving spaces, punctuation and everything else as typed. */
const LETTER_CASES: readonly { id: CaseId; name: string; convert: (text: string) => string }[] = [
  { id: 'lower', name: 'lowercase', convert: lower },
  { id: 'upper', name: 'UPPERCASE', convert: (text) => text.toUpperCase() },
  { id: 'alternating', name: 'aLtErNaTiNg CaSe', convert: alternate },
  { id: 'inverted', name: 'iNVERTED cASE', convert: invert },
];

/** Cases that split each line into words and join them again. */
const WORD_CASES: readonly { id: CaseId; name: string; join: (words: string[]) => string }[] = [
  { id: 'sentence', name: 'Sentence case', join: (words) => words.map((word, index) => (index === 0 ? capitalize(word) : lower(word))).join(' ') },
  { id: 'title', name: 'Title Case', join: (words) => words.map(capitalize).join(' ') },
  { id: 'none', name: 'no case', join: (words) => words.map(lower).join(' ') },
  { id: 'camel', name: 'camelCase', join: (words) => words.map((word, index) => (index === 0 ? lower(word) : capitalize(word))).join('') },
  { id: 'pascal', name: 'PascalCase', join: (words) => words.map(capitalize).join('') },
  { id: 'snake', name: 'snake_case', join: (words) => words.map(lower).join('_') },
  { id: 'constant', name: 'CONSTANT_CASE', join: (words) => words.map(upper).join('_') },
  { id: 'kebab', name: 'kebab-case', join: (words) => words.map(lower).join('-') },
  { id: 'cobol', name: 'COBOL-CASE', join: (words) => words.map(upper).join('-') },
  { id: 'train', name: 'Train-Case', join: (words) => words.map(capitalize).join('-') },
  { id: 'dot', name: 'dot.case', join: (words) => words.map(lower).join('.') },
  { id: 'path', name: 'path/case', join: (words) => words.map(lower).join('/') },
];

/** The text in each case that changes only its letters. */
export function letterCases(text: string): CaseResult[] {
  return LETTER_CASES.map(({ id, name, convert }) => ({ id, name, value: convert(text) }));
}

/**
 * The text in each case that splits it into words and joins them again. Each line is converted on its own, and line
 * breaks are kept as typed, so a list of names converts one name per line.
 */
export function wordCases(text: string): CaseResult[] {
  const parts = text.split(LINE_BREAK);
  // Even parts are lines and odd parts the line breaks between them. Split each line once for every case.
  const lines = parts.map((part, index) => (index % 2 === 0 ? splitWords(part) : part));
  return WORD_CASES.map(({ id, name, join }) => ({
    id,
    name,
    value: lines.map((line) => (typeof line === 'string' ? line : join(line))).join(''),
  }));
}

/** The text in one case. */
export function toCase(text: string, id: CaseId): string {
  const result = [...letterCases(text), ...wordCases(text)].find((item) => item.id === id);
  if (!result) throw new Error(`Unknown case: ${id}`);
  return result.value;
}

const LINE_BREAK = /(\r\n|\r|\n)/;
/** A Greek small sigma at the end of a word: after a letter, and not before another letter or a combining mark. */
const FINAL_SIGMA = /(\p{L}\p{M}*)\u03C3(?![\p{L}\p{M}])/gu;
const UPPER = /\p{Lu}/u;
const LOWER = /\p{Ll}/u;

/**
 * Lowercase, with a sigma at the end of a Greek word written as the final form. `toLowerCase` does that in most
 * engines, but not in Hermes, which runs the app.
 */
function lower(text: string): string {
  return withFinalSigma(text.toLowerCase());
}

function withFinalSigma(text: string): string {
  return text.replace(FINAL_SIGMA, '$1\u03C2');
}

function upper(word: string): string {
  return word.toUpperCase();
}

/** The first character in uppercase and the rest in lowercase. A word starting with a digit is all lowercase. */
function capitalize(word: string): string {
  const [first = '', ...rest] = Array.from(word);
  return withFinalSigma(first.toUpperCase() + rest.join('').toLowerCase());
}

/** Lowercase and uppercase letters in turn, starting with lowercase. Characters without case are skipped. */
function alternate(text: string): string {
  let letters = 0;
  return Array.from(text, (char) => {
    const lowered = char.toLowerCase();
    const raised = char.toUpperCase();
    if (lowered === raised) return char;
    return letters++ % 2 === 0 ? lowered : raised;
  }).join('');
}

/** Uppercase letters made lowercase and lowercase letters made uppercase. */
function invert(text: string): string {
  const inverted = Array.from(text, (char) => {
    if (UPPER.test(char)) return char.toLowerCase();
    if (LOWER.test(char)) return char.toUpperCase();
    return char;
  }).join('');
  return withFinalSigma(inverted);
}
