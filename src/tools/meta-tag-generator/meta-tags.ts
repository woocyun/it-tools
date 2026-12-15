// Builds the <meta> and <link> tags a page needs for search engines and link previews.
//
// Sources for the property names:
// - The Open Graph protocol, https://ogp.me (read 2026-12-15): og:title, og:type, og:url, og:image, og:description,
//   og:site_name, og:locale ("of the format language_TERRITORY"), and the image's structured properties
//   og:image:width, og:image:height and og:image:alt. Open Graph tags use the `property` attribute. The global types
//   are website, article, book and profile, plus the music.* and video.* verticals.
// - X's "Cards markup" reference, https://developer.x.com/en/docs/x-for-websites/cards/overview/markup: twitter:card
//   (summary, summary_large_image, app or player), twitter:site and twitter:creator (@username), with the `name`
//   attribute. X reads og:title, og:description and og:image when the twitter: equivalents are missing, so those are
//   not repeated. The page redirected when checked on 2026-12-15; the names were confirmed from search engines' copy
//   of it and match the older Summary Card pages.
// - The HTML Standard's `name="description"`, `name="robots"` (robots directives as search engines document them),
//   `name="theme-color"` and `<link rel="canonical">`.

import { escapeAttribute, escapeText } from '@/xml/escape';
import { serializeHost } from '@/url/host';
import { parseUrl } from '@/url/url';

export const OG_TYPES = [
  'website',
  'article',
  'profile',
  'book',
  'music.song',
  'music.album',
  'music.playlist',
  'music.radio_station',
  'video.movie',
  'video.episode',
  'video.tv_show',
  'video.other',
] as const;

export type OgType = (typeof OG_TYPES)[number];

export type CardType = 'summary' | 'summary_large_image';

export type RobotsDirective = 'noindex' | 'nofollow' | 'noarchive' | 'nosnippet' | 'noimageindex';

export const ROBOTS_DIRECTIVES: readonly { directive: RobotsDirective; label: string }[] = [
  { directive: 'noindex', label: 'Keep out of search results' },
  { directive: 'nofollow', label: "Don't follow links" },
  { directive: 'noarchive', label: "Don't show a cached copy" },
  { directive: 'nosnippet', label: "Don't show a snippet" },
  { directive: 'noimageindex', label: "Don't index images" },
];

export type MetaFields = {
  title: string;
  description: string;
  canonicalUrl: string;
  /** A BCP 47 tag such as `en-US`. It belongs on the `<html>` element, not in a meta tag. */
  language: string;
  themeColor: string;
  robots: Readonly<Record<RobotsDirective, boolean>>;
  ogType: OgType;
  siteName: string;
  /** Defaults to the canonical URL. */
  ogUrl: string;
  /** Defaults to the title. */
  ogTitle: string;
  /** Defaults to the description. */
  ogDescription: string;
  imageUrl: string;
  imageWidth: string;
  imageHeight: string;
  imageAlt: string;
  /** Defaults to the language when it names a region, written as `en_US`. */
  locale: string;
  cardType: CardType;
  twitterSite: string;
  twitterCreator: string;
};

export const emptyFields: MetaFields = {
  title: '',
  description: '',
  canonicalUrl: '',
  language: '',
  themeColor: '',
  robots: { noindex: false, nofollow: false, noarchive: false, nosnippet: false, noimageindex: false },
  ogType: 'website',
  siteName: '',
  ogUrl: '',
  ogTitle: '',
  ogDescription: '',
  imageUrl: '',
  imageWidth: '',
  imageHeight: '',
  imageAlt: '',
  locale: '',
  cardType: 'summary_large_image',
  twitterSite: '',
  twitterCreator: '',
};

/** Typical display limits in search results. They are guidance: engines cut by width, not a fixed count. */
export const TITLE_GUIDE = 60;
export const DESCRIPTION_GUIDE = 160;

/** Trims text and joins its lines and runs of spaces into single spaces. */
export function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Length in characters (code points), as a reader would count them. */
export function characterCount(text: string): number {
  return Array.from(cleanText(text)).length;
}

/** The `og:locale` form of a language tag that names a region, such as `en-us` to `en_US`. Otherwise empty. */
export function localeFromLanguage(language: string): string {
  const match = /^([a-z]{2,3})[-_]([a-z]{2})$/i.exec(language.trim());
  return match ? `${match[1].toLowerCase()}_${match[2].toUpperCase()}` : '';
}

/** A handle with one leading `@`, or empty. */
export function normalizeHandle(handle: string): string {
  const bare = handle.trim().replace(/^@+/, '');
  return bare === '' ? '' : `@${bare}`;
}

/** The values the tags are built from, after defaults are filled in. */
export type ResolvedFields = {
  title: string;
  description: string;
  canonicalUrl: string;
  language: string;
  ogUrl: string;
  ogTitle: string;
  ogDescription: string;
  siteName: string;
  imageUrl: string;
  imageAlt: string;
  locale: string;
  twitterSite: string;
  twitterCreator: string;
};

export function resolveFields(fields: MetaFields): ResolvedFields {
  const title = cleanText(fields.title);
  const description = cleanText(fields.description);
  const canonicalUrl = fields.canonicalUrl.trim();
  const language = fields.language.trim();
  return {
    title,
    description,
    canonicalUrl,
    language,
    ogUrl: fields.ogUrl.trim() || canonicalUrl,
    ogTitle: cleanText(fields.ogTitle) || title,
    ogDescription: cleanText(fields.ogDescription) || description,
    siteName: cleanText(fields.siteName),
    imageUrl: fields.imageUrl.trim(),
    imageAlt: cleanText(fields.imageAlt),
    locale: fields.locale.trim() || localeFromLanguage(language),
    twitterSite: normalizeHandle(fields.twitterSite),
    twitterCreator: normalizeHandle(fields.twitterCreator),
  };
}

function meta(attribute: 'name' | 'property', key: string, content: string): string {
  return `<meta ${attribute}="${key}" content="${escapeAttribute(content)}">`;
}

/** The robots directives that are on, in a fixed order, or empty when the page may be indexed as usual. */
export function robotsContent(robots: MetaFields['robots']): string {
  return ROBOTS_DIRECTIVES.filter(({ directive }) => robots[directive])
    .map(({ directive }) => directive)
    .join(', ');
}

/** A positive whole number of pixels, or empty. */
function pixels(text: string): string {
  const trimmed = text.trim();
  return /^[1-9][0-9]*$/.test(trimmed) ? trimmed : '';
}

/**
 * The tags, one per line, in the order they usually appear in a page's head. Fields that are empty produce no tag.
 * `og:type` and `twitter:card` always have a value, so they are added only when another Open Graph tag, or any other
 * tag, is present.
 */
export function buildTags(fields: MetaFields): string[] {
  const values = resolveFields(fields);
  const general: string[] = [];
  if (values.title) general.push(`<title>${escapeText(values.title)}</title>`);
  if (values.description) general.push(meta('name', 'description', values.description));
  if (values.canonicalUrl) general.push(`<link rel="canonical" href="${escapeAttribute(values.canonicalUrl)}">`);
  const robots = robotsContent(fields.robots);
  if (robots) general.push(meta('name', 'robots', robots));
  const themeColor = fields.themeColor.trim();
  if (themeColor) general.push(meta('name', 'theme-color', themeColor));

  const openGraph: string[] = [];
  if (values.siteName) openGraph.push(meta('property', 'og:site_name', values.siteName));
  if (values.ogUrl) openGraph.push(meta('property', 'og:url', values.ogUrl));
  if (values.ogTitle) openGraph.push(meta('property', 'og:title', values.ogTitle));
  if (values.ogDescription) openGraph.push(meta('property', 'og:description', values.ogDescription));
  if (values.locale) openGraph.push(meta('property', 'og:locale', values.locale));
  if (values.imageUrl) {
    openGraph.push(meta('property', 'og:image', values.imageUrl));
    const width = pixels(fields.imageWidth);
    const height = pixels(fields.imageHeight);
    if (width) openGraph.push(meta('property', 'og:image:width', width));
    if (height) openGraph.push(meta('property', 'og:image:height', height));
    if (values.imageAlt) openGraph.push(meta('property', 'og:image:alt', values.imageAlt));
  }
  if (openGraph.length > 0) openGraph.unshift(meta('property', 'og:type', fields.ogType));

  const twitter: string[] = [];
  if (values.twitterSite) twitter.push(meta('name', 'twitter:site', values.twitterSite));
  if (values.twitterCreator) twitter.push(meta('name', 'twitter:creator', values.twitterCreator));
  if (general.length + openGraph.length + twitter.length > 0) {
    twitter.unshift(meta('name', 'twitter:card', fields.cardType));
  }

  return [...general, ...openGraph, ...twitter];
}

/** The `<html>` start tag that carries the language, or empty. */
export function htmlStartTag(fields: MetaFields): string {
  const language = fields.language.trim();
  return language ? `<html lang="${escapeAttribute(language)}">` : '';
}

/** Why a URL may not work in link previews, or `null` when it is an absolute `https://` URL. */
export function urlWarning(url: string): string | null {
  const trimmed = url.trim();
  if (trimmed === '') return null;
  const parsed = parseUrl(trimmed);
  if (!parsed.ok) return 'is not an absolute URL. Previews need the full address, starting with https://.';
  if (parsed.url.scheme === 'http') return 'uses http://. Use https://, which some apps require.';
  if (parsed.url.scheme !== 'https') return 'should be an https:// address.';
  return null;
}

export type FieldWarning = { field: string; message: string };

/** Problems worth pointing out, in the order the fields appear. */
export function fieldWarnings(fields: MetaFields): FieldWarning[] {
  const warnings: FieldWarning[] = [];
  const urls: [string, string, string][] = [
    ['Canonical URL', 'canonical URL', fields.canonicalUrl],
    ['Open Graph URL', 'Open Graph URL', fields.ogUrl],
    ['Image URL', 'image URL', fields.imageUrl],
  ];
  for (const [field, phrase, url] of urls) {
    const message = urlWarning(url);
    if (message) warnings.push({ field, message: `The ${phrase} ${message}` });
  }
  for (const [field, value] of [
    ['Image width', fields.imageWidth],
    ['Image height', fields.imageHeight],
  ] as const) {
    if (value.trim() !== '' && pixels(value) === '') {
      warnings.push({ field, message: `The ${field.toLowerCase()} should be a whole number of pixels; it is left out.` });
    }
  }
  if (fields.imageUrl.trim() !== '' && cleanText(fields.imageAlt) === '') {
    warnings.push({ field: 'Image alt text', message: 'Add alt text describing the image, as Open Graph asks.' });
  }
  for (const [field, value] of [
    ['Site handle', fields.twitterSite],
    ['Creator handle', fields.twitterCreator],
  ] as const) {
    const handle = normalizeHandle(value);
    if (handle !== '' && !/^@[A-Za-z0-9_]{1,15}$/.test(handle)) {
      warnings.push({
        field,
        message: `The ${field.toLowerCase()} should be up to 15 letters, digits or underscores after the @.`,
      });
    }
  }
  return warnings;
}

/** The host to show in a preview, such as `example.com`, from the Open Graph URL or the canonical URL. */
export function previewHost(fields: MetaFields): string {
  const parsed = parseUrl(resolveFields(fields).ogUrl);
  if (!parsed.ok || parsed.url.host === null) return '';
  return serializeHost(parsed.url.host, true).replace(/^www\./, '');
}
