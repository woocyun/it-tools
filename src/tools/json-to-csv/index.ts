import type { Tool } from '../types';
import { JsonToCsvScreen } from './screen';

export const jsonToCsv: Tool = {
  id: 'json-to-csv',
  name: 'JSON to CSV',
  category: 'development',
  summary: 'Convert JSON rows to CSV and back',
  keywords: ['json', 'csv', 'spreadsheet', 'excel', 'numbers', 'sheets', 'convert', 'table', 'tsv', 'export', 'import'],
  icon: 'tablecells',
  Screen: JsonToCsvScreen,
};
