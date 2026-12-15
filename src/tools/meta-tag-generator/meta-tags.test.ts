import {
  buildTags,
  characterCount,
  emptyFields,
  fieldWarnings,
  htmlStartTag,
  localeFromLanguage,
  normalizeHandle,
  previewHost,
  robotsContent,
  urlWarning,
  type MetaFields,
} from './meta-tags';

function fields(overrides: Partial<MetaFields>): MetaFields {
  return { ...emptyFields, ...overrides };
}

const noRobots = emptyFields.robots;

describe('buildTags', () => {
  it('produces nothing for an empty form', () => {
    expect(buildTags(emptyFields)).toEqual([]);
    expect(htmlStartTag(emptyFields)).toBe('');
  });

  it('builds the general tags', () => {
    expect(
      buildTags(
        fields({
          description: 'A short page',
          canonicalUrl: 'https://example.com/page',
          themeColor: '#0B5CC4',
          cardType: 'summary',
        }),
      ),
    ).toEqual([
      '<meta name="description" content="A short page">',
      '<link rel="canonical" href="https://example.com/page">',
      '<meta name="theme-color" content="#0B5CC4">',
      '<meta property="og:type" content="website">',
      '<meta property="og:url" content="https://example.com/page">',
      '<meta property="og:description" content="A short page">',
      '<meta name="twitter:card" content="summary">',
    ]);
  });

  it('defaults the Open Graph title, description and URL to the general ones', () => {
    const tags = buildTags(fields({ title: 'Home', description: 'Welcome', canonicalUrl: 'https://example.com/' }));
    expect(tags).toEqual([
      '<title>Home</title>',
      '<meta name="description" content="Welcome">',
      '<link rel="canonical" href="https://example.com/">',
      '<meta property="og:type" content="website">',
      '<meta property="og:url" content="https://example.com/">',
      '<meta property="og:title" content="Home">',
      '<meta property="og:description" content="Welcome">',
      '<meta name="twitter:card" content="summary_large_image">',
    ]);
  });

  it('uses Open Graph values that are filled in over the defaults', () => {
    const tags = buildTags(
      fields({
        title: 'Home',
        description: 'Welcome',
        canonicalUrl: 'https://example.com/',
        ogTitle: 'Shared home',
        ogDescription: 'Shared welcome',
        ogUrl: 'https://example.org/',
      }),
    );
    expect(tags).toContain('<meta property="og:title" content="Shared home">');
    expect(tags).toContain('<meta property="og:description" content="Shared welcome">');
    expect(tags).toContain('<meta property="og:url" content="https://example.org/">');
    expect(tags).not.toContain('<meta property="og:title" content="Home">');
  });

  it('builds every Open Graph tag, with og:type first', () => {
    const tags = buildTags(
      fields({
        ogType: 'article',
        siteName: 'Example',
        ogUrl: 'https://example.com/post',
        ogTitle: 'A post',
        ogDescription: 'About it',
        imageUrl: 'https://example.com/card.png',
        imageWidth: '1200',
        imageHeight: '630',
        imageAlt: 'A chart',
        locale: 'en_GB',
      }),
    );
    expect(tags).toEqual([
      '<meta property="og:type" content="article">',
      '<meta property="og:site_name" content="Example">',
      '<meta property="og:url" content="https://example.com/post">',
      '<meta property="og:title" content="A post">',
      '<meta property="og:description" content="About it">',
      '<meta property="og:locale" content="en_GB">',
      '<meta property="og:image" content="https://example.com/card.png">',
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:image:alt" content="A chart">',
      '<meta name="twitter:card" content="summary_large_image">',
    ]);
  });

  it('leaves out image details when there is no image, and sizes that are not whole numbers', () => {
    expect(buildTags(fields({ imageWidth: '1200', imageAlt: 'A chart' }))).toEqual([]);
    const tags = buildTags(fields({ imageUrl: 'https://example.com/a.png', imageWidth: '12.5', imageHeight: '0' }));
    expect(tags.some((tag) => tag.includes('og:image:width'))).toBe(false);
    expect(tags.some((tag) => tag.includes('og:image:height'))).toBe(false);
  });

  it('builds the X card tags, adding the @', () => {
    expect(buildTags(fields({ twitterSite: 'example', twitterCreator: '@@writer', cardType: 'summary' }))).toEqual([
      '<meta name="twitter:card" content="summary">',
      '<meta name="twitter:site" content="@example">',
      '<meta name="twitter:creator" content="@writer">',
    ]);
  });

  it('escapes attribute values and the title', () => {
    const tags = buildTags(
      fields({ title: 'Fish & <Chips>', description: 'Say "hi" & <b>', canonicalUrl: 'https://example.com/?a=1&b=2' }),
    );
    expect(tags[0]).toBe('<title>Fish &amp; &lt;Chips&gt;</title>');
    expect(tags[1]).toBe('<meta name="description" content="Say &quot;hi&quot; &amp; &lt;b>">');
    expect(tags[2]).toBe('<link rel="canonical" href="https://example.com/?a=1&amp;b=2">');
  });

  it('joins lines and spaces in text, and leaves out fields of only spaces', () => {
    expect(buildTags(fields({ description: '  one\n two  ', siteName: '   ', cardType: 'summary' }))).toEqual([
      '<meta name="description" content="one two">',
      '<meta property="og:type" content="website">',
      '<meta property="og:description" content="one two">',
      '<meta name="twitter:card" content="summary">',
    ]);
  });

  it('defaults og:locale from a language with a region', () => {
    const tags = buildTags(fields({ language: 'en-us' }));
    expect(tags).toContain('<meta property="og:locale" content="en_US">');
    expect(buildTags(fields({ language: 'en' }))).toEqual([]);
    expect(buildTags(fields({ language: 'en-US', locale: 'fr_FR' }))).toContain(
      '<meta property="og:locale" content="fr_FR">',
    );
  });
});

describe('robots', () => {
  it('adds no tag when every directive is off', () => {
    expect(robotsContent(noRobots)).toBe('');
    expect(buildTags(fields({ title: 'A' })).some((tag) => tag.includes('robots'))).toBe(false);
  });

  it('lists the directives that are on, in a fixed order', () => {
    expect(robotsContent({ ...noRobots, noindex: true })).toBe('noindex');
    expect(robotsContent({ ...noRobots, nofollow: true, noindex: true })).toBe('noindex, nofollow');
    expect(robotsContent({ ...noRobots, noimageindex: true, nosnippet: true })).toBe('nosnippet, noimageindex');
    expect(
      robotsContent({ noindex: true, nofollow: true, noarchive: true, nosnippet: true, noimageindex: true }),
    ).toBe('noindex, nofollow, noarchive, nosnippet, noimageindex');
  });

  it('writes the robots tag', () => {
    expect(buildTags(fields({ robots: { ...noRobots, noindex: true, nofollow: true }, cardType: 'summary' }))).toEqual(
      ['<meta name="robots" content="noindex, nofollow">', '<meta name="twitter:card" content="summary">'],
    );
  });
});

describe('htmlStartTag', () => {
  it('carries the language, escaped', () => {
    expect(htmlStartTag(fields({ language: ' en-GB ' }))).toBe('<html lang="en-GB">');
    expect(htmlStartTag(fields({ language: 'x"y' }))).toBe('<html lang="x&quot;y">');
  });
});

describe('helpers', () => {
  it('converts language tags to locales', () => {
    expect(localeFromLanguage('pt-br')).toBe('pt_BR');
    expect(localeFromLanguage('en_GB')).toBe('en_GB');
    expect(localeFromLanguage('de')).toBe('');
    expect(localeFromLanguage('zh-Hant-TW')).toBe('');
  });

  it('normalizes handles', () => {
    expect(normalizeHandle('')).toBe('');
    expect(normalizeHandle(' @ ')).toBe('');
    expect(normalizeHandle('name')).toBe('@name');
  });

  it('finds the host for the preview', () => {
    expect(previewHost(fields({ canonicalUrl: 'https://www.example.com/a' }))).toBe('example.com');
    expect(previewHost(fields({ canonicalUrl: 'https://example.com/', ogUrl: 'https://example.org/' }))).toBe(
      'example.org',
    );
    expect(previewHost(fields({ canonicalUrl: '/relative' }))).toBe('');
  });

  it('counts characters, not UTF-16 units', () => {
    expect(characterCount(' caf\u00e9 \u{1F600} ')).toBe(6);
  });
});

describe('warnings', () => {
  it('accepts absolute https URLs and empty fields', () => {
    expect(urlWarning('')).toBeNull();
    expect(urlWarning('https://example.com/a.png')).toBeNull();
    expect(urlWarning('HTTPS://EXAMPLE.COM')).toBeNull();
  });

  it('warns about relative, http and other URLs', () => {
    expect(urlWarning('/images/a.png')).toMatch(/not an absolute URL/);
    expect(urlWarning('example.com/a.png')).toMatch(/not an absolute URL/);
    expect(urlWarning('http://example.com/')).toMatch(/http:\/\//);
    expect(urlWarning('ftp://example.com/a.png')).toMatch(/https:\/\//);
    expect(urlWarning('https://exa mple.com/')).toMatch(/not an absolute URL/);
  });

  it('names the field', () => {
    const warnings = fieldWarnings(
      fields({ canonicalUrl: 'http://example.com/', imageUrl: '/a.png', imageAlt: 'A chart', ogUrl: '' }),
    );
    expect(warnings.map((warning) => warning.field)).toEqual(['Canonical URL', 'Image URL']);
    expect(warnings[0].message).toMatch(/^The canonical URL uses http/);
  });

  it('asks for alt text, whole-number sizes and valid handles', () => {
    const warnings = fieldWarnings(
      fields({
        imageUrl: 'https://example.com/a.png',
        imageWidth: 'wide',
        twitterSite: 'has space',
        twitterCreator: '@fine_name',
      }),
    );
    expect(warnings.map((warning) => warning.field)).toEqual(['Image width', 'Image alt text', 'Site handle']);
  });
});
