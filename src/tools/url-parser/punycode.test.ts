import { punycodeDecode, punycodeEncode } from './punycode';

// Samples from RFC 3492, section 7.1, and common host names.
const SAMPLES: readonly [string, string][] = [
  ['bücher', 'bcher-kva'],
  ['münchen', 'mnchen-3ya'],
  ['ü', 'tda'],
  ['faß', 'fa-hia'],
  ['абв', '80acd'],
  ['\u{1f4a9}', 'ls8h'],
  ['他们为什么不说中文', 'ihqwcrb4cv8a8dqg056pqjye'],
  ['3年B組金八先生', '3B-ww4c5e180e575a65lsy2b'],
  ['ليهمابتكلموشعربي؟', 'egbpdaj6bu4bxfgehfvwxn'],
];

describe('punycodeEncode', () => {
  it.each(SAMPLES)('encodes %p as %p', (text, encoded) => {
    expect(punycodeEncode(text)).toBe(encoded);
  });

  it('writes ASCII text followed by a delimiter', () => {
    expect(punycodeEncode('abc')).toBe('abc-');
  });
});

describe('punycodeDecode', () => {
  it.each(SAMPLES)('decodes %p back from %p', (text, encoded) => {
    expect(punycodeDecode(encoded)).toBe(text);
  });

  it('reads digits in either case and keeps the case of ASCII letters', () => {
    expect(punycodeDecode('MNCHEN-3YA')).toBe('M\u00fcNCHEN');
  });

  it.each([
    ['zz', 'stops in the middle of a number'],
    ['-abc', 'has a delimiter with nothing before it'],
    ['a-b!', 'has a character that is not a digit'],
    ['ü-tda', 'has non-ASCII text before the delimiter'],
    ['99999999999', 'overflows'],
  ])('rejects %p, which %s', (input) => {
    expect(punycodeDecode(input)).toBeNull();
  });
});
