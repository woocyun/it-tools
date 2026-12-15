import type { Tool } from '../types';
import { ChronometerScreen } from './screen';

export const chronometer: Tool = {
  id: 'chronometer',
  name: 'Chronometer',
  category: 'measurement',
  summary: 'A stopwatch with laps',
  keywords: ['stopwatch', 'timer', 'lap', 'laps', 'split', 'chronometer', 'chrono', 'time', 'elapsed', 'race'],
  icon: 'stopwatch',
  Screen: ChronometerScreen,
};
