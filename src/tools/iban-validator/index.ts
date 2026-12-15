import type { Tool } from '../types';
import { IbanValidatorScreen } from './screen';

export const ibanValidator: Tool = {
  id: 'iban-validator',
  name: 'IBAN validator',
  category: 'data',
  summary: 'Check an IBAN and take it apart',
  keywords: ['iban', 'bank', 'account', 'bban', 'validate', 'check digits', 'mod 97', 'iso 13616', 'sepa', 'swift', 'parser'],
  icon: 'building.columns',
  Screen: IbanValidatorScreen,
};
