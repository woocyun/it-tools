import type { Tool } from '../types';
import { SlugifyScreen } from './screen';

export const slugify: Tool = {
  id: 'slugify',
  name: 'Slugify',
  category: 'web',
  summary: 'Turn text into a URL-safe slug',
  keywords: ['slug', 'url', 'permalink', 'kebab', 'seo', 'path', 'title', 'transliterate', 'accents', 'ascii'],
  icon: 'link.circle',
  Screen: SlugifyScreen,
};
