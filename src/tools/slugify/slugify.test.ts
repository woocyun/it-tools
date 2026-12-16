import { defaultOptions, slugify, type SlugOptions } from './slugify';

function slug(text: string, options: Partial<SlugOptions> = {}): string {
  return slugify(text, { ...defaultOptions, ...options }).slug;
}

describe('slugify', () => {
  it('joins lowercase words with hyphens', () => {
    expect(slug('Héllo, Wörld! 2026')).toBe('hello-world-2026');
    expect(slug('The Quick Brown Fox')).toBe('the-quick-brown-fox');
  });

  it('collapses runs of separators and punctuation, with none at the ends', () => {
    expect(slug('  --Hello ... world!!  __')).toBe('hello-world');
    expect(slug('a / b & c + d')).toBe('a-b-c-d');
    expect(slug('one\ntwo\tthree')).toBe('one-two-three');
  });

  it('splits camelCase and acronyms like the case converter', () => {
    expect(slug('fooBar')).toBe('foo-bar');
    expect(slug('XMLHttpRequest')).toBe('xml-http-request');
    expect(slug('base64Encode')).toBe('base64-encode');
    expect(slug('snake_case_name')).toBe('snake-case-name');
  });

  it('drops apostrophes inside words', () => {
    expect(slug("Don't stop")).toBe('dont-stop');
    expect(slug('It\u2019s here')).toBe('its-here');
  });

  it('removes accents from Latin letters', () => {
    expect(slug('Crème brûlée à la française')).toBe('creme-brulee-a-la-francaise');
    expect(slug('Ångström São Paulo Čeština Đà Nẵng')).toBe('angstrom-sao-paulo-cestina-da-nang');
  });

  it('removes accents written as separate combining marks', () => {
    expect(slug('Cafe\u0301')).toBe('cafe');
  });

  it('spells out letters that do not decompose', () => {
    expect(slug('Straße')).toBe('strasse');
    expect(slug('Æble Øl Œuvre')).toBe('aeble-ol-oeuvre');
    expect(slug('Łódź Đorđe Þór')).toBe('lodz-dorde-thor');
    expect(slug('ÆbleKage')).toBe('aeble-kage');
  });

  it('drops other scripts and emoji when ASCII only is on, and says so', () => {
    expect(slug('Привет мир')).toBe('');
    expect(slug('Hello мир')).toBe('hello');
    expect(slug('🎉🎉')).toBe('');
    expect(slug('foo🎉bar')).toBe('foo-bar');
    expect(slugify('Hello мир').dropped).toBe(true);
    expect(slugify('Héllo').dropped).toBe(false);
    expect(slugify('🎉').dropped).toBe(false);
  });

  it('keeps other scripts when ASCII only is off', () => {
    const unicode = { asciiOnly: false };
    expect(slug('Привет, мир!', unicode)).toBe('привет-мир');
    expect(slug('Καλημέρα κόσμε', unicode)).toBe('καλημέρα-κόσμε');
    expect(slug('你好 世界', unicode)).toBe('你好-世界');
    expect(slug('Crème Брюле', unicode)).toBe('creme-брюле');
    expect(slug('й', unicode)).toBe('й');
    expect(slugify('Привет', { ...defaultOptions, asciiOnly: false }).dropped).toBe(false);
  });

  it('writes a Greek sigma at the end of a word in its final form', () => {
    expect(slug('ΚΟΣΜΟΣ ΣΑΣ', { asciiOnly: false })).toBe('κοσμος-σας');
  });

  it('drops emoji and their variation selectors and keycaps when ASCII only is off', () => {
    const unicode = { asciiOnly: false };
    expect(slug('I ❤\uFE0F NY', unicode)).toBe('i-ny');
    expect(slug('1\uFE0F\u20E3 two', unicode)).toBe('1-two');
    expect(slug('🎉', unicode)).toBe('');
  });

  it('uses the chosen separator', () => {
    expect(slug('Hello big world', { separator: '_' })).toBe('hello_big_world');
    expect(slug('Hello big world', { separator: '.' })).toBe('hello.big.world');
    expect(slug('a-b_c.d', { separator: '_' })).toBe('a_b_c_d');
  });

  it('keeps the case as typed when lowercase is off', () => {
    expect(slug('Héllo Wörld', { lowercase: false })).toBe('Hello-World');
    expect(slug('fooBar', { lowercase: false })).toBe('foo-Bar');
  });

  it('finds nothing in empty text or text without letters or digits', () => {
    expect(slug('')).toBe('');
    expect(slug('  --  !! ')).toBe('');
  });

  describe('maximum length', () => {
    it('keeps whole words that fit', () => {
      expect(slugify('hello big world', { ...defaultOptions, maxLength: 10 })).toEqual({
        slug: 'hello-big',
        dropped: false,
        shortened: true,
        cutWord: false,
      });
      expect(slug('hello big world', { maxLength: 9 })).toBe('hello-big');
      expect(slug('hello big world', { maxLength: 8 })).toBe('hello');
    });

    it('never leaves a trailing separator', () => {
      expect(slug('hello big world', { maxLength: 6 })).toBe('hello');
    });

    it('leaves text that fits as it is', () => {
      expect(slugify('hello world', { ...defaultOptions, maxLength: 11 })).toMatchObject({
        slug: 'hello-world',
        shortened: false,
      });
    });

    it('cuts the first word when it is longer than the limit on its own', () => {
      expect(slugify('extraordinary day', { ...defaultOptions, maxLength: 5 })).toEqual({
        slug: 'extra',
        dropped: false,
        shortened: true,
        cutWord: true,
      });
    });

    it('counts characters, not UTF-16 units', () => {
      expect(slug('𝒳𝒴 ab', { asciiOnly: false, maxLength: 5 })).toBe('𝒳𝒴-ab');
    });

    it('gives nothing for a limit of zero', () => {
      expect(slug('hello', { maxLength: 0 })).toBe('');
    });

    it('marks a slug emptied by a limit of zero as shortened, so the screen can say why it is empty', () => {
      expect(slugify('hello', { ...defaultOptions, maxLength: 0 })).toMatchObject({ slug: '', shortened: true });
      expect(slugify('!!', { ...defaultOptions, maxLength: 0 })).toMatchObject({ slug: '', shortened: false });
    });
  });
});
