import { graphemes } from './graphemes';

describe('graphemes', () => {
  it('gives nothing for empty text', () => {
    expect(graphemes('')).toEqual([]);
  });

  it('keeps plain characters apart', () => {
    expect(graphemes('a b!')).toEqual(['a', ' ', 'b', '!']);
  });

  it('keeps combining marks with their letter', () => {
    expect(graphemes('e\u0301a')).toEqual(['e\u0301', 'a']);
    expect(graphemes('a\u0323\u0302')).toHaveLength(1);
  });

  it('keeps a CRLF together and other line breaks apart', () => {
    expect(graphemes('a\r\n\n\r')).toEqual(['a', '\r\n', '\n', '\r']);
  });

  it('counts an emoji sequence as one', () => {
    for (const emoji of ['😀', '👍🏽', '❤️', '👨‍👩‍👧‍👦', '🏳️‍🌈', '1️⃣', '🇫🇷', '🏴󠁧󠁢󠁳󠁣󠁴󠁿']) {
      expect(graphemes(emoji)).toEqual([emoji]);
    }
  });

  it('keeps emoji next to each other apart', () => {
    expect(graphemes('😀😀')).toHaveLength(2);
    expect(graphemes('🇫🇷🇯🇵🇩')).toEqual(['🇫🇷', '🇯🇵', '🇩']);
  });

  it('puts a lone surrogate on its own', () => {
    expect(graphemes('a\ud83db')).toEqual(['a', '\ud83d', 'b']);
  });

  it('agrees with Intl.Segmenter across scripts', () => {
    const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
    const samples = [
      'Crème brûlée',
      'Tiếng Việt'.normalize('NFD'),
      '한국어 텍스트',
      '한국어 텍스트'.normalize('NFD'),
      '日本語のテキスト。',
      'がぎぐ'.normalize('NFD'),
      'ภาษาไทย น้ำ',
      'ພາສາລາວ ນ້ຳ',
      'مرحبا بالعالم',
      'العَرَبِيَّة',
      'שָׁלוֹם',
      'नमस्ते क्षत्रिय',
      'বাংলা ক্ষ',
      'ગુજરાતી ક્ષ',
      'తెలుగు క్ష',
      'മലയാളം ക്ഷ',
      'தமிழ் நிலை',
      'မြန်မာစာ',
      '\u0301a‍b\u200Bc',
      '\u0600١ \u0600',
      '👩🏿‍🚀👩‍❤️‍💋‍👨 🇺🇳🇺🇳',
    ];
    for (const sample of samples) {
      expect(graphemes(sample)).toEqual(Array.from(segmenter.segment(sample), ({ segment }) => segment));
    }
  });
});
