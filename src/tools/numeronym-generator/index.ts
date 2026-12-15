import type { Tool } from '../types';
import { NumeronymGeneratorScreen } from './screen';

export const numeronymGenerator: Tool = {
  id: 'numeronym-generator',
  name: 'Numeronym generator',
  category: 'text',
  summary: 'Shorten words like i18n, l10n and a11y',
  keywords: ['numeronym', 'i18n', 'l10n', 'a11y', 'k8s', 'abbreviation', 'shorten', 'acronym', 'word'],
  icon: 'textformat.abc',
  Screen: NumeronymGeneratorScreen,
};
