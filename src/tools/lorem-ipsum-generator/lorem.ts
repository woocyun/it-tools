/**
 * Placeholder text built from Latin words.
 *
 * Source: Cicero, "De finibus bonorum et malorum", book 1, sections 32-33
 * (45 BC, public domain). The classic "Lorem ipsum" passage is a scrambled
 * excerpt of this text: "lorem" is the tail of "dolorem", and "adipiscing" a
 * variant of "adipisci". The vocabulary below is every distinct word of that
 * Latin passage, plus the words of the classic opening sentence.
 */
const CICERO =
  'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium ' +
  'totam rem aperiam eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta ' +
  'sunt explicabo nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit sed quia ' +
  'consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt neque porro quisquam est qui ' +
  'dolorem ipsum quia dolor sit amet consectetur adipisci velit sed quia non numquam eius modi tempora ' +
  'incidunt ut labore et dolore magnam aliquam quaerat voluptatem ut enim ad minima veniam quis nostrum ' +
  'exercitationem ullam corporis suscipit laboriosam nisi ut aliquid ex ea commodi consequatur quis autem ' +
  'vel eum iure reprehenderit qui in ea voluptate velit esse quam nihil molestiae consequatur vel illum ' +
  'qui dolorem eum fugiat quo voluptas nulla pariatur at vero eos et accusamus et iusto odio dignissimos ' +
  'ducimus qui blanditiis praesentium voluptatum deleniti atque corrupti quos dolores et quas molestias ' +
  'excepturi sint obcaecati cupiditate non provident similique sunt in culpa qui officia deserunt ' +
  'mollitia animi id est laborum et dolorum fuga et harum quidem rerum facilis est et expedita ' +
  'distinctio nam libero tempore cum soluta nobis est eligendi optio cumque nihil impedit quo minus id ' +
  'quod maxime placeat facere possimus omnis voluptas assumenda est omnis dolor repellendus temporibus ' +
  'autem quibusdam et aut officiis debitis aut rerum necessitatibus saepe eveniet ut et voluptates ' +
  'repudiandae sint et molestiae non recusandae itaque earum rerum hic tenetur a sapiente delectus ut ' +
  'aut reiciendis voluptatibus maiores alias consequatur aut perferendis doloribus asperiores repellat';

/** The classic opening sentence, as words. A comma follows "amet". */
const CLASSIC_WORDS = ['lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit'];
const CLASSIC_COMMA_AFTER = 4;

export const CLASSIC_OPENING = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';

export const VOCABULARY: readonly string[] = [...new Set([...CICERO.toLowerCase().split(' '), ...CLASSIC_WORDS])];

export type LoremUnit = 'paragraphs' | 'sentences' | 'words';
export type LoremFormat = 'text' | 'html';

export type LoremOptions = {
  unit: LoremUnit;
  /** How many paragraphs, sentences or words. At least 1. */
  count: number;
  startWithClassic: boolean;
};

/** Returns a number from 0 (inclusive) to 1 (exclusive), like `Math.random`. */
export type Random = () => number;

export const WORDS_PER_SENTENCE = { min: 5, max: 14 } as const;
export const SENTENCES_PER_PARAGRAPH = { min: 3, max: 7 } as const;
/** About one word in ten is followed by a comma. */
const COMMA_CHANCE = 0.1;

/** A small seeded generator (mulberry32), so tests can repeat a run. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function between(random: Random, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** Joins words into a sentence: a capital first letter, a comma now and then, a period at the end. */
function sentenceFrom(words: readonly string[], commaAfter: ReadonlySet<number>): string {
  const parts = words.map((word, index) => {
    const text = index === 0 ? capitalise(word) : word;
    return commaAfter.has(index) && index < words.length - 1 ? `${text},` : text;
  });
  return `${parts.join(' ')}.`;
}

/** Writes sentences, word by word, so the classic opening and exact word counts are easy to keep. */
class Writer {
  private previous = '';

  constructor(private readonly random: Random) {}

  private word(): string {
    let word: string;
    do {
      word = VOCABULARY[Math.floor(this.random() * VOCABULARY.length)];
    } while (word === this.previous);
    this.previous = word;
    return word;
  }

  /** A sentence of `length` words, or of a random length within the usual range. */
  sentence(length = between(this.random, WORDS_PER_SENTENCE.min, WORDS_PER_SENTENCE.max)): string {
    const words: string[] = [];
    const commaAfter = new Set<number>();
    for (let index = 0; index < length; index += 1) {
      words.push(this.word());
      // No comma after the first word or before the last two, so a sentence never ends ", x."
      if (index > 0 && index < length - 2 && this.random() < COMMA_CHANCE) commaAfter.add(index);
    }
    return sentenceFrom(words, commaAfter);
  }

  /** The classic opening, cut to `length` words when that is shorter. */
  classic(length = CLASSIC_WORDS.length): string {
    const words = CLASSIC_WORDS.slice(0, length);
    this.previous = words[words.length - 1];
    return sentenceFrom(words, new Set([CLASSIC_COMMA_AFTER]));
  }

  /** `count` sentences; the first is the classic opening when asked. */
  sentences(count: number, startWithClassic: boolean): string[] {
    const result: string[] = [];
    for (let index = 0; index < count; index += 1) {
      result.push(index === 0 && startWithClassic ? this.classic() : this.sentence());
    }
    return result;
  }

  /**
   * Exactly `count` words, in sentences of the usual lengths. Only when fewer
   * words are left than a sentence's shortest length is a sentence shorter.
   */
  words(count: number, startWithClassic: boolean): string[] {
    const result: string[] = [];
    let left = count;
    if (startWithClassic) {
      const length = Math.min(left, CLASSIC_WORDS.length);
      result.push(this.classic(length));
      left -= length;
    }
    while (left > 0) {
      // Take the rest when it fits in one sentence; otherwise leave enough for a whole sentence after this one.
      const length =
        left <= WORDS_PER_SENTENCE.max
          ? left
          : Math.min(left - WORDS_PER_SENTENCE.min, between(this.random, WORDS_PER_SENTENCE.min, WORDS_PER_SENTENCE.max));
      result.push(this.sentence(length));
      left -= length;
    }
    return result;
  }
}

/**
 * Generates placeholder text as paragraphs of plain text. Sentences and words
 * come as a single paragraph.
 */
export function generateLorem(options: LoremOptions, random: Random = Math.random): string[] {
  const writer = new Writer(random);
  const count = Math.max(1, Math.floor(options.count));
  switch (options.unit) {
    case 'words':
      return [writer.words(count, options.startWithClassic).join(' ')];
    case 'sentences':
      return [writer.sentences(count, options.startWithClassic).join(' ')];
    case 'paragraphs': {
      const paragraphs: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const sentences = between(random, SENTENCES_PER_PARAGRAPH.min, SENTENCES_PER_PARAGRAPH.max);
        paragraphs.push(writer.sentences(sentences, index === 0 && options.startWithClassic).join(' '));
      }
      return paragraphs;
    }
  }
}

/** Plain text puts a blank line between paragraphs; HTML puts each in a `<p>` element, one per line. */
export function formatLorem(paragraphs: readonly string[], format: LoremFormat): string {
  return format === 'html'
    ? paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join('\n')
    : paragraphs.join('\n\n');
}
