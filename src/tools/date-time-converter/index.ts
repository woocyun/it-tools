import type { Tool } from '../types';
import { DateTimeConverterScreen } from './screen';

export const dateTimeConverter: Tool = {
  id: 'date-time-converter',
  name: 'Date-time converter',
  category: 'converter',
  summary: 'Convert dates between ISO, Unix and more',
  keywords: [
    'date',
    'time',
    'timestamp',
    'epoch',
    'unix',
    'iso 8601',
    'rfc 2822',
    'rfc 7231',
    'http',
    'utc',
    'gmt',
    'time zone',
    'timezone',
    'excel',
    'serial',
    'week number',
    'day of year',
    'relative',
  ],
  icon: 'calendar.badge.clock',
  Screen: DateTimeConverterScreen,
};
