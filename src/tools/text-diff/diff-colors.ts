import { useColorScheme } from 'react-native';

/** Backgrounds and signs for removed and added lines. Text on them keeps the theme's text color. */
export type DiffColors = {
  removedLine: string;
  removedWord: string;
  removedSign: string;
  addedLine: string;
  addedWord: string;
  addedSign: string;
  /** Side-by-side view: the empty side next to a line that has no counterpart. */
  empty: string;
};

const light: DiffColors = {
  removedLine: '#FFEBE9',
  removedWord: '#FFC0BA',
  removedSign: '#B3261E',
  addedLine: '#E3F6E8',
  addedWord: '#A6E6B5',
  addedSign: '#18712F',
  empty: '#F2F2F7',
};

const dark: DiffColors = {
  removedLine: '#3B1A1B',
  removedWord: '#7D2C2E',
  removedSign: '#FF8A80',
  addedLine: '#15351F',
  addedWord: '#22693A',
  addedSign: '#6FDD8B',
  empty: '#141416',
};

export function useDiffColors(): DiffColors {
  return useColorScheme() === 'dark' ? dark : light;
}
