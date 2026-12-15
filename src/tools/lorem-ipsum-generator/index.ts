import type { Tool } from '../types';
import { LoremIpsumGeneratorScreen } from './screen';

export const loremIpsumGenerator: Tool = {
  id: 'lorem-ipsum-generator',
  name: 'Lorem ipsum generator',
  category: 'text',
  summary: 'Placeholder text in paragraphs or words',
  keywords: ['lorem', 'ipsum', 'placeholder', 'dummy text', 'filler', 'latin', 'paragraphs', 'mock', 'sample text'],
  icon: 'text.justify.leading',
  Screen: LoremIpsumGeneratorScreen,
};
