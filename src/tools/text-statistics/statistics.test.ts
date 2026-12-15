import { textStatistics } from './statistics';

const words = (text: string) => textStatistics(text).words;
const sentences = (text: string) => textStatistics(text).sentences;
const lines = (text: string) => textStatistics(text).lines;
const paragraphs = (text: string) => textStatistics(text).paragraphs;

describe('textStatistics', () => {
  it('is all zeros for empty text', () => {
    expect(textStatistics('')).toEqual({
      characters: 0,
      charactersWithoutWhitespace: 0,
      words: 0,
      sentences: 0,
      lines: 0,
      paragraphs: 0,
      bytes: 0,
    });
  });

  it('counts everything in ordinary text', () => {
    expect(textStatistics('Hello, world! How are you?\n\nFine.')).toEqual({
      characters: 33,
      charactersWithoutWhitespace: 27,
      words: 6,
      sentences: 3,
      lines: 3,
      paragraphs: 2,
      bytes: 33,
    });
  });

  it('finds no words, sentences or paragraphs in whitespace', () => {
    expect(textStatistics(' \t\n  ')).toEqual({
      characters: 5,
      charactersWithoutWhitespace: 0,
      words: 0,
      sentences: 0,
      lines: 2,
      paragraphs: 0,
      bytes: 5,
    });
  });

  it('gives the same counts for CRLF and LF, apart from the size', () => {
    const text = 'One two.\nThree.\n\nFour\n';
    const { bytes, ...counts } = textStatistics(text);
    expect(textStatistics(text.replaceAll('\n', '\r\n'))).toEqual({ ...counts, bytes: bytes + 4 });
  });

  describe('characters', () => {
    it('counts what a reader sees, and bytes of UTF-8', () => {
      expect(textStatistics('é')).toMatchObject({ characters: 1, bytes: 2 });
      expect(textStatistics('e\u0301')).toMatchObject({ characters: 1, bytes: 3 });
      expect(textStatistics('👨‍👩‍👧‍👦')).toMatchObject({ characters: 1, bytes: 25 });
      expect(textStatistics('中文')).toMatchObject({ characters: 2, bytes: 6 });
    });

    it('leaves out every kind of whitespace', () => {
      expect(textStatistics('a\u00A0b\u3000c\t\r\nd').charactersWithoutWhitespace).toBe(4);
    });
  });

  describe('words', () => {
    it('ignores runs of whitespace and whitespace at the ends', () => {
      expect(words('  one \t two\n\n three  ')).toBe(3);
    });

    it('keeps apostrophes, hyphens and periods inside a word', () => {
      expect(words("don't well-known example.com 3.14 1,000")).toBe(5);
    });

    it('does not count punctuation or emoji alone', () => {
      expect(words('this - that & (those) 🎉 ...')).toBe(3);
    });

    it('separates words at an em dash', () => {
      expect(words('yes—no — maybe')).toBe(3);
    });

    it('counts words in other scripts that use spaces', () => {
      expect(words('Привет, мир')).toBe(2);
      expect(words('مرحبا بالعالم')).toBe(2);
      expect(words('안녕하세요 세계')).toBe(2);
      expect(words('नमस्ते दुनिया')).toBe(2);
      expect(words('crème brûlée'.normalize('NFD'))).toBe(2);
    });

    it('counts each Chinese or Japanese character', () => {
      expect(words('你好，世界。')).toBe(4);
      expect(words('コーヒーです')).toBe(6);
      expect(words('iPhone を買う')).toBe(4);
    });
  });

  describe('sentences', () => {
    it('counts text with no closing punctuation as one', () => {
      expect(sentences('hello')).toBe(1);
      expect(sentences('One. two')).toBe(2);
    });

    it('treats a run of marks as one end', () => {
      expect(sentences('What?! No... Yes…')).toBe(3);
    });

    it('looks past closing quotes and brackets', () => {
      expect(sentences('He said "stop." Then (he left.) Done.')).toBe(3);
    });

    it('does not end at a period inside a word or number', () => {
      expect(sentences('Version 1.2.3 of example.com costs 3.14.')).toBe(1);
    });

    it('does not end at initials and common abbreviations', () => {
      expect(sentences('Dr. J. Smith met Mrs. Lee, e.g. on Monday.')).toBe(1);
      expect(sentences('Ask him first. Then go.')).toBe(2);
    });

    it('runs over a line break but not over a blank line', () => {
      expect(sentences('A sentence\nover two lines.')).toBe(1);
      expect(sentences('A heading\n\nA sentence.')).toBe(2);
    });

    it('does not count list numbers or stray punctuation', () => {
      expect(sentences('1. First thing.\n2. Second thing.')).toBe(2);
      expect(sentences('...')).toBe(0);
      expect(sentences('42')).toBe(1);
    });

    it('knows the sentence ends of other scripts', () => {
      expect(sentences('你好。你好吗？很好！')).toBe(3);
      expect(sentences('「はい。」と言った。')).toBe(2);
      expect(sentences('كيف حالك؟ بخير.')).toBe(2);
      expect(sentences('यह एक है। यह दो है।')).toBe(2);
    });
  });

  describe('lines', () => {
    it('does not count another line after a trailing line break', () => {
      expect(lines('a')).toBe(1);
      expect(lines('a\n')).toBe(1);
      expect(lines('a\n\n')).toBe(2);
      expect(lines('a\nb')).toBe(2);
      expect(lines('\n')).toBe(1);
    });

    it('reads every kind of line break', () => {
      expect(lines('a\r\nb\rc\nd\u2028e\u2029f')).toBe(6);
    });
  });

  describe('paragraphs', () => {
    it('separates at one or more blank lines', () => {
      expect(paragraphs('a\nb')).toBe(1);
      expect(paragraphs('a\n\nb')).toBe(2);
      expect(paragraphs('\n\na\n \t\n\n\nb\n\n')).toBe(2);
    });
  });

  it('handles long text in reasonable time', () => {
    expect(textStatistics('.'.repeat(200_000) + 'a').characters).toBe(200_001);
    expect(textStatistics('a' + '\u0301'.repeat(200_000)).characters).toBe(1);
  });
});
