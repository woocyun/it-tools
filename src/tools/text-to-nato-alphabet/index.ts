import type { Tool } from '../types';
import { TextToNatoAlphabetScreen } from './screen';

export const textToNatoAlphabet: Tool = {
  id: 'text-to-nato-alphabet',
  name: 'Text to NATO alphabet',
  category: 'converter',
  summary: 'Spell text with the NATO phonetic alphabet',
  keywords: ['nato', 'phonetic', 'spelling', 'alphabet', 'icao', 'radio', 'alfa', 'bravo', 'spell', 'aviation'],
  icon: 'antenna.radiowaves.left.and.right',
  Screen: TextToNatoAlphabetScreen,
};
