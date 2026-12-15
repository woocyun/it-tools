import type { Tool } from '../types';
import { RomanNumeralConverterScreen } from './screen';

export const romanNumeralConverter: Tool = {
  id: 'roman-numeral-converter',
  name: 'Roman numeral converter',
  category: 'converter',
  summary: 'Convert numbers to Roman numerals and back',
  keywords: ['roman', 'numerals', 'latin', 'number', 'year', 'date', 'clock'],
  icon: 'building.columns',
  Screen: RomanNumeralConverterScreen,
};
