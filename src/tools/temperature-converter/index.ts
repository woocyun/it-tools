import type { Tool } from '../types';
import { TemperatureConverterScreen } from './screen';

export const temperatureConverter: Tool = {
  id: 'temperature-converter',
  name: 'Temperature converter',
  category: 'measurement',
  summary: 'Convert between Celsius, Fahrenheit, Kelvin and more',
  keywords: [
    'celsius',
    'centigrade',
    'fahrenheit',
    'kelvin',
    'rankine',
    'delisle',
    'newton',
    'réaumur',
    'reaumur',
    'rømer',
    'romer',
    'degrees',
    'heat',
    'weather',
    'unit',
  ],
  icon: 'thermometer.medium',
  Screen: TemperatureConverterScreen,
};
