import type { Tool } from '../types';
import { EmailNormalizerScreen } from './screen';

export const emailNormalizer: Tool = {
  id: 'email-normalizer',
  name: 'Email normalizer',
  category: 'development',
  summary: 'Canonical email addresses, deduplicated',
  keywords: [
    'email',
    'e-mail',
    'address',
    'normalize',
    'normalise',
    'canonical',
    'gmail',
    'googlemail',
    'outlook',
    'yahoo',
    'dedupe',
    'duplicates',
    'alias',
    'plus',
    'tag',
    'sub-address',
    'subaddressing',
    'validate',
    'rfc 5322',
    'punycode',
    'idn',
  ],
  icon: 'at',
  Screen: EmailNormalizerScreen,
};
