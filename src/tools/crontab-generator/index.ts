import type { Tool } from '../types';
import { CrontabGeneratorScreen } from './screen';

export const crontabGenerator: Tool = {
  id: 'crontab-generator',
  name: 'Crontab generator',
  category: 'development',
  summary: 'Explain and build cron schedules',
  keywords: ['cron', 'crontab', 'schedule', 'job', 'expression', 'recurring', 'timer', 'vixie', 'cronie', 'next run'],
  icon: 'clock.arrow.circlepath',
  Screen: CrontabGeneratorScreen,
};
