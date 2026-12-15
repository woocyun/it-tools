import { textStatistics } from '../text-statistics/statistics';
import {
  CLASSIC_OPENING,
  formatLorem,
  generateLorem,
  SENTENCES_PER_PARAGRAPH,
  seededRandom,
  VOCABULARY,
  WORDS_PER_SENTENCE,
  type LoremOptions,
} from './lorem';

function generate(options: LoremOptions, seed = 1): string[] {
  return generateLorem(options, seededRandom(seed));
}

function sentencesOf(text: string): string[] {
  return text.split(/(?<=\.) /);
}

function wordsOf(sentence: string): string[] {
  return sentence.replace(/[.,]/g, '').split(' ');
}

describe('generateLorem', () => {
  it('gives exactly the number of words asked for', () => {
    for (const count of [1, 2, 7, 8, 9, 50, 333]) {
      for (const startWithClassic of [true, false]) {
        const [text] = generate({ unit: 'words', count, startWithClassic }, count);
        expect(textStatistics(text).words).toBe(count);
      }
    }
  });

  it('keeps every sentence of a word count within the usual lengths', () => {
    for (const count of [5, 14, 15, 19, 20, 51, 333]) {
      for (let seed = 1; seed <= 10; seed += 1) {
        const [text] = generate({ unit: 'words', count, startWithClassic: false }, seed);
        for (const sentence of sentencesOf(text)) {
          expect(wordsOf(sentence).length).toBeGreaterThanOrEqual(WORDS_PER_SENTENCE.min);
          expect(wordsOf(sentence).length).toBeLessThanOrEqual(WORDS_PER_SENTENCE.max);
        }
      }
    }
  });

  it('gives exactly the number of sentences asked for', () => {
    for (const count of [1, 5, 40]) {
      const paragraphs = generate({ unit: 'sentences', count, startWithClassic: false }, count);
      expect(paragraphs).toHaveLength(1);
      expect(sentencesOf(paragraphs[0])).toHaveLength(count);
    }
  });

  it('gives exactly the number of paragraphs asked for, each of a sensible length', () => {
    const paragraphs = generate({ unit: 'paragraphs', count: 12, startWithClassic: false });
    expect(paragraphs).toHaveLength(12);
    for (const paragraph of paragraphs) {
      const sentences = sentencesOf(paragraph);
      expect(sentences.length).toBeGreaterThanOrEqual(SENTENCES_PER_PARAGRAPH.min);
      expect(sentences.length).toBeLessThanOrEqual(SENTENCES_PER_PARAGRAPH.max);
      for (const sentence of sentences) {
        expect(wordsOf(sentence).length).toBeGreaterThanOrEqual(WORDS_PER_SENTENCE.min);
        expect(wordsOf(sentence).length).toBeLessThanOrEqual(WORDS_PER_SENTENCE.max);
      }
    }
  });

  it('starts with the classic opening when asked', () => {
    for (const unit of ['paragraphs', 'sentences', 'words'] as const) {
      const [first] = generate({ unit, count: 20, startWithClassic: true });
      expect(first.startsWith(`${CLASSIC_OPENING} `)).toBe(true);
    }
    expect(generate({ unit: 'sentences', count: 1, startWithClassic: true })).toEqual([CLASSIC_OPENING]);
  });

  it('cuts the classic opening short for a few words', () => {
    expect(generate({ unit: 'words', count: 3, startWithClassic: true })).toEqual(['Lorem ipsum dolor.']);
    expect(generate({ unit: 'words', count: 5, startWithClassic: true })).toEqual(['Lorem ipsum dolor sit amet.']);
    expect(generate({ unit: 'words', count: 6, startWithClassic: true })).toEqual([
      'Lorem ipsum dolor sit amet, consectetur.',
    ]);
  });

  it('does not start with the classic opening when not asked', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const [first] = generate({ unit: 'paragraphs', count: 1, startWithClassic: false }, seed);
      expect(first.startsWith('Lorem ipsum dolor sit amet')).toBe(false);
    }
  });

  it('writes sentences with capitals, commas and periods', () => {
    const [text] = generate({ unit: 'sentences', count: 200, startWithClassic: false });
    const sentences = sentencesOf(text);
    for (const sentence of sentences) {
      expect(sentence).toMatch(/^[A-Z][a-z]*(,? [a-z]+)*\.$/);
      expect(sentence).not.toMatch(/, \S+\.$/);
    }
    expect(text).toContain(',');
  });

  it('uses only the Latin vocabulary and never repeats a word twice in a row', () => {
    const [text] = generate({ unit: 'words', count: 2000, startWithClassic: false });
    const words = text.toLowerCase().replace(/[.,]/g, '').split(' ');
    const vocabulary = new Set(VOCABULARY);
    words.forEach((word, index) => {
      expect(vocabulary.has(word)).toBe(true);
      if (index > 0) expect(word).not.toBe(words[index - 1]);
    });
  });

  it('repeats exactly with the same seed and varies with another', () => {
    const options: LoremOptions = { unit: 'paragraphs', count: 4, startWithClassic: true };
    expect(generate(options, 42)).toEqual(generate(options, 42));
    expect(generate(options, 42)).not.toEqual(generate(options, 43));
  });

  it('treats a count below one as one', () => {
    expect(generate({ unit: 'paragraphs', count: 0, startWithClassic: false })).toHaveLength(1);
  });
});

describe('VOCABULARY', () => {
  it('holds distinct lowercase Latin words, including the classic ones', () => {
    expect(new Set(VOCABULARY).size).toBe(VOCABULARY.length);
    for (const word of VOCABULARY) expect(word).toMatch(/^[a-z]+$/);
    for (const word of ['lorem', 'ipsum', 'dolor', 'adipiscing', 'elit', 'voluptatem']) {
      expect(VOCABULARY).toContain(word);
    }
    expect(VOCABULARY.length).toBeGreaterThan(150);
  });
});

describe('formatLorem', () => {
  it('separates plain paragraphs with a blank line', () => {
    expect(formatLorem(['One.', 'Two.'], 'text')).toBe('One.\n\nTwo.');
  });

  it('wraps each paragraph in a p element for HTML', () => {
    expect(formatLorem(['One.', 'Two.'], 'html')).toBe('<p>One.</p>\n<p>Two.</p>');
  });

  it('keeps the word count when written as HTML paragraphs', () => {
    const paragraphs = generate({ unit: 'paragraphs', count: 3, startWithClassic: true });
    const html = formatLorem(paragraphs, 'html');
    expect(html.split('\n')).toHaveLength(3);
    expect(html.startsWith(`<p>${CLASSIC_OPENING} `)).toBe(true);
    expect(textStatistics(formatLorem(paragraphs, 'text')).words).toBe(
      paragraphs.reduce((sum, paragraph) => sum + wordsOf(paragraph).length, 0),
    );
  });
});
