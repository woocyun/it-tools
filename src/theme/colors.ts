/**
 * Color roles for the light and dark appearance.
 *
 * Text and icon colors are chosen to keep at least 4.5:1 contrast on the
 * surfaces they sit on. Dark mode needs two accent blues: one bright enough to
 * read as text on a dark card, and a deeper one that can sit behind a white
 * button label.
 */
export type ThemeColors = {
  /** Screen background behind grouped cards. */
  background: string;
  /** Grouped card surface. */
  card: string;
  /** Primary text. */
  text: string;
  /** Section headers, subtitles and footnotes. */
  textSecondary: string;
  /** Hairline between rows inside a card. */
  separator: string;
  /** Accent for text and icons. */
  accent: string;
  /** Accent for filled buttons and icon tiles. */
  accentFill: string;
  /** Text and icons on top of `accentFill` or `neutralFill`. */
  onFill: string;
  /** Neutral fill for category icon tiles. */
  neutralFill: string;
  /** Track of segmented controls and steppers, and secondary buttons. */
  control: string;
  /** Selected segment inside a `control` track. */
  controlSelected: string;
  /** Disclosure chevrons. */
  chevron: string;
  /** Validation messages. */
  danger: string;
};

export const lightColors: ThemeColors = {
  background: '#F2F2F7',
  card: '#FFFFFF',
  text: '#1C1C1E',
  textSecondary: '#636368',
  separator: '#ECECF0',
  accent: '#0B5CC4',
  accentFill: '#0B5CC4',
  onFill: '#FFFFFF',
  neutralFill: '#48484D',
  control: '#E4E4EA',
  controlSelected: '#FFFFFF',
  chevron: '#8A8A8F',
  danger: '#B3261E',
};

export const darkColors: ThemeColors = {
  background: '#000000',
  card: '#1C1C1E',
  text: '#FFFFFF',
  textSecondary: '#98989F',
  separator: '#2E2E31',
  accent: '#4DA2FF',
  accentFill: '#0B6FE0',
  onFill: '#FFFFFF',
  neutralFill: '#636366',
  control: '#2F2F33',
  controlSelected: '#636366',
  chevron: '#5A5A5F',
  danger: '#FF8A80',
};
