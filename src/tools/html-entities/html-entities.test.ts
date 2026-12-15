import { LEGACY_NAMES, NAMED_REFERENCES } from './entity-table';
import { decodeEntities, encodeEntities, namedReferences } from './html-entities';

describe('the entity table', () => {
  const references = namedReferences();

  it('has every named reference in the HTML Standard', () => {
    expect(references).toHaveLength(2231);
    expect(references.filter((reference) => !reference.name.endsWith(';'))).toHaveLength(106);
  });

  it('decodes every reference to its listed characters', () => {
    for (const { name, characters } of references) {
      expect([name, decodeEntities(name)]).toEqual([name, characters]);
    }
  });

  it('stores names and characters without spaces, so the separator is safe', () => {
    for (const line of [...NAMED_REFERENCES, ...LEGACY_NAMES]) {
      expect(line).not.toMatch(/^ | $| {2}/);
    }
  });

  it('includes references made of two code points', () => {
    expect(decodeEntities('&NotEqualTilde;')).toBe('≂̸');
    expect(decodeEntities('&fjlig;')).toBe('fj');
  });
});

describe('encodeEntities', () => {
  it('escapes only the five characters HTML requires', () => {
    expect(encodeEntities(`<a href="x">Tom & Jerry's</a>`, 'required')).toBe(
      '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;',
    );
    expect(encodeEntities('café 😀', 'required')).toBe('café 😀');
    expect(encodeEntities('', 'required')).toBe('');
  });

  it('escapes characters outside ASCII by name where one exists', () => {
    expect(encodeEntities('café', 'non-ascii', 'named')).toBe('caf&eacute;');
    expect(encodeEntities('\u00A0© → ∑', 'non-ascii', 'named')).toBe('&nbsp;&copy; &rarr; &sum;');
    expect(encodeEntities('α', 'non-ascii', 'named')).toBe('&alpha;');
  });

  it('falls back to a decimal reference when a character has no name', () => {
    expect(encodeEntities('中', 'non-ascii', 'named')).toBe('&#20013;');
  });

  it('writes decimal and hexadecimal references', () => {
    expect(encodeEntities('é', 'non-ascii', 'decimal')).toBe('&#233;');
    expect(encodeEntities('é', 'non-ascii', 'hex')).toBe('&#xE9;');
    expect(encodeEntities('a<é', 'non-ascii', 'hex')).toBe('a&lt;&#xE9;');
  });

  it('writes one reference for a character outside the Basic Multilingual Plane', () => {
    expect(encodeEntities('😀', 'non-ascii', 'decimal')).toBe('&#128512;');
    expect(encodeEntities('😀', 'non-ascii', 'hex')).toBe('&#x1F600;');
    expect(encodeEntities('😀', 'non-ascii', 'named')).toBe('&#128512;');
    expect(encodeEntities('𝔄', 'non-ascii', 'named')).toBe('&Afr;');
  });

  it('keeps ASCII other than the five as it is', () => {
    expect(encodeEntities('a\tb\nc;#', 'non-ascii', 'hex')).toBe('a\tb\nc;#');
  });
});

describe('decodeEntities', () => {
  it('decodes named, decimal and hexadecimal references', () => {
    expect(decodeEntities('caf&eacute; &#233; &#xE9; &#XE9;')).toBe('café é é é');
    expect(decodeEntities('&lt;p&gt;Tom &amp; Jerry&apos;s&lt;/p&gt;')).toBe("<p>Tom & Jerry's</p>");
  });

  it('decodes references outside the Basic Multilingual Plane', () => {
    expect(decodeEntities('&#128512; &#x1f600;')).toBe('😀 😀');
  });

  it('decodes legacy names without a semicolon', () => {
    expect(decodeEntities('&amp &copy 2024 &copy2024')).toBe('& © 2024 ©2024');
    expect(decodeEntities('&AMP&LT')).toBe('&<');
  });

  it('takes the longest legacy name that starts the reference', () => {
    expect(decodeEntities('&notin;')).toBe('∉');
    expect(decodeEntities('&notit;')).toBe('¬it;');
    expect(decodeEntities('&ampx;')).toBe('&x;');
  });

  it('needs a semicolon for names that are not legacy', () => {
    expect(decodeEntities('&rarr')).toBe('&rarr');
    expect(decodeEntities('&rarr;')).toBe('→');
  });

  it('leaves unknown names and bare ampersands as they are', () => {
    expect(decodeEntities('&foo; &Amp; & &; &#; &#x; &#xG;')).toBe('&foo; &Amp; & &; &#; &#x; &#xG;');
    expect(decodeEntities('a && b')).toBe('a && b');
  });

  it('decodes numeric references without a semicolon', () => {
    expect(decodeEntities('&#65&#x42z')).toBe('ABz');
  });

  it('replaces references to 0, surrogates and values above U+10FFFF with U+FFFD', () => {
    expect(decodeEntities('&#0;')).toBe('�');
    expect(decodeEntities('&#x0;')).toBe('�');
    expect(decodeEntities('&#xD800;&#xDFFF;&#55357;')).toBe('���');
    expect(decodeEntities('&#x110000;&#1114112;')).toBe('��');
    expect(decodeEntities('&#x10FFFF;')).toBe('\u{10FFFF}');
    expect(decodeEntities('&#99999999999999999999999;')).toBe('�');
    expect(decodeEntities('&#x0000000041;')).toBe('A');
  });

  it('reads C1 control codes as Windows-1252, as the standard does', () => {
    expect(decodeEntities('&#128;&#x99;&#x9F;')).toBe('€™Ÿ');
    const windows1252 = new TextDecoder('windows-1252');
    for (let code = 0x80; code <= 0x9f; code++) {
      expect([code, decodeEntities(`&#${code};`)]).toEqual([code, windows1252.decode(Uint8Array.of(code))]);
    }
  });

  it('keeps the C1 codes Windows-1252 leaves undefined', () => {
    expect(decodeEntities('&#x81;&#x8D;&#x8F;&#x90;&#x9D;')).toBe('\u0081\u008D\u008F\u0090\u009D');
  });

  it('decodes each reference once, not the result again', () => {
    expect(decodeEntities('&amp;lt;')).toBe('&lt;');
  });
});

describe('round trips', () => {
  const samples = [
    '',
    'plain text',
    `<script>alert("x & 'y'")</script>`,
    'café naïve Ωmega → ∑ ½ ™ \u00A0',
    'emoji 😀👍🏽 and 𝔄 and 中文',
    'fj ≂̸ & &amp; literally',
    'line one\nline two\ttabbed',
  ];

  it.each(['required', 'non-ascii'] as const)('decodes what %s encoding produces', (scope) => {
    for (const style of ['named', 'decimal', 'hex'] as const) {
      for (const sample of samples) {
        expect(decodeEntities(encodeEntities(sample, scope, style))).toBe(sample);
      }
    }
  });

  it('writes only ASCII when escaping every non-ASCII character', () => {
    for (const style of ['named', 'decimal', 'hex'] as const) {
      for (const sample of samples) {
        expect(encodeEntities(sample, 'non-ascii', style)).toMatch(/^[\x00-\x7F]*$/);
      }
    }
  });
});
