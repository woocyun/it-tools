import { utf8Encode } from '@/encoding/utf8';

import { graphemes } from '@/text/graphemes';

export type TextStatistics = {
  /** Characters as a reader sees them, so an emoji is one. A line break is one too. */
  characters: number;
  charactersWithoutWhitespace: number;
  words: number;
  sentences: number;
  lines: number;
  paragraphs: number;
  /** Size of the text in UTF-8. */
  bytes: number;
};

const WHITESPACE = /^\p{White_Space}+$/u;
const LETTER = /\p{L}/u;
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;
const LINE_BREAK = /\r\n|[\n\r\u0085\u2028\u2029]/;

/** An em dash or a zero-width space, which separate words as whitespace does. */
const WORD_SEPARATOR = /^[—\u200B]/;
/** A Chinese character or Japanese kana. These are written with no spaces between words. */
const IDEOGRAPH_OR_KANA =
  /^(?=[\p{L}\p{N}])[\p{Script_Extensions=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}]/u;

/** Punctuation that can end a sentence, then any quotes or brackets that close after it. */
const SENTENCE_END = /([\p{Sentence_Terminal}…]+)["'*_\p{Pe}\p{Pf}\p{Pi}]*/gu;
/** Chinese and Japanese sentence ends, which are not followed by a space. */
const FULL_WIDTH_END = /[。！？｡]/;
/** An initial, the end of an abbreviation such as "e.g", or a common title. */
const ABBREVIATION = /(?:^|[^\p{L}\p{M}\p{N}])(?:\p{L}|mr|mrs|ms|dr|prof|st|vs)$/iu;
/** Long enough to hold any match of `ABBREVIATION`. */
const ABBREVIATION_LENGTH = 8;

/**
 * Words are runs of text between whitespace that have a letter or digit in
 * them, so "don't" and "well-known" are one word and a lone "-" is none. Each
 * Chinese or Japanese character counts as a word, as word processors count
 * them. Other scripts written without spaces, such as Thai, would need a
 * dictionary to split, so a run of them is one word.
 */
function countWords(clusters: readonly string[]): number {
  let count = 0;
  let inWord = false;
  for (const cluster of clusters) {
    if (IDEOGRAPH_OR_KANA.test(cluster)) {
      count += 1;
      inWord = false;
    } else if (WHITESPACE.test(cluster) || WORD_SEPARATOR.test(cluster)) {
      inWord = false;
    } else if (!inWord && LETTER_OR_NUMBER.test(cluster)) {
      count += 1;
      inWord = true;
    }
  }
  return count;
}

/** Lines, without their line breaks. A break at the very end does not start another line. */
function splitLines(text: string): string[] {
  const lines = text.split(LINE_BREAK);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** Blocks of text with one or more blank lines between them. */
function splitParagraphs(lines: readonly string[]): string[] {
  const paragraphs: string[][] = [];
  let current: string[] | null = null;
  for (const line of lines) {
    if (line === '' || WHITESPACE.test(line)) {
      current = null;
    } else if (current) {
      current.push(line);
    } else {
      current = [line];
      paragraphs.push(current);
    }
  }
  return paragraphs.map((paragraph) => paragraph.join('\n'));
}

/**
 * Sentences in one paragraph. A sentence can run over a line break, and the
 * last one needs no punctuation. A period inside a number, a file name or a
 * common abbreviation does not end a sentence, and neither does the number of
 * a list item. This is an estimate: telling every abbreviation from the end of
 * a sentence takes an understanding of the text.
 */
function countSentences(paragraph: string): number {
  let count = 0;
  let start = 0;
  for (const match of paragraph.matchAll(SENTENCE_END)) {
    const [whole, mark] = match;
    const end = match.index + whole.length;
    const endsHere =
      end === paragraph.length || FULL_WIDTH_END.test(mark) || WHITESPACE.test(paragraph.charAt(end));
    if (!endsHere) continue;
    const before = paragraph.slice(Math.max(start, match.index - ABBREVIATION_LENGTH), match.index);
    if (whole === '.' && end < paragraph.length && ABBREVIATION.test(before)) continue;
    if (LETTER.test(paragraph.slice(start, end))) count += 1;
    start = end;
  }
  if (LETTER.test(paragraph.slice(start))) count += 1;
  // A paragraph of numbers alone is still a sentence.
  return count === 0 && LETTER_OR_NUMBER.test(paragraph) ? 1 : count;
}

export function textStatistics(text: string): TextStatistics {
  const clusters = graphemes(text);
  const lines = splitLines(text);
  const paragraphs = splitParagraphs(lines);
  return {
    characters: clusters.length,
    charactersWithoutWhitespace: clusters.filter((cluster) => !WHITESPACE.test(cluster)).length,
    words: countWords(clusters),
    sentences: paragraphs.reduce((total, paragraph) => total + countSentences(paragraph), 0),
    lines: lines.length,
    paragraphs: paragraphs.length,
    bytes: utf8Encode(text).length,
  };
}
