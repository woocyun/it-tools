import type { Tool } from '../types';
import { MetaTagGeneratorScreen } from './screen';

export const metaTagGenerator: Tool = {
  id: 'meta-tag-generator',
  name: 'Meta tag generator',
  category: 'web',
  summary: 'Build SEO and link preview tags for a page',
  keywords: [
    'meta',
    'meta tags',
    'seo',
    'open graph',
    'og',
    'og:image',
    'twitter card',
    'x card',
    'social',
    'link preview',
    'canonical',
    'robots',
    'noindex',
    'theme color',
    'html',
    'head',
  ],
  icon: 'tag',
  Screen: MetaTagGeneratorScreen,
};
