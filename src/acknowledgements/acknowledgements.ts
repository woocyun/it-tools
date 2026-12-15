import { ACKNOWLEDGEMENTS, LICENCE_TEXTS } from './acknowledgement-table';
import type { Acknowledgement } from './types';

export type { Acknowledgement } from './types';
export { ACKNOWLEDGEMENTS } from './acknowledgement-table';

export function getAcknowledgement(id: string): Acknowledgement | undefined {
  return ACKNOWLEDGEMENTS.find((entry) => entry.id === id);
}

/** The entry's licence text, reflowed for a narrow screen, or null when it has none. */
export function licenceText(entry: Acknowledgement): string | null {
  return entry.text === null ? null : reflow(LICENCE_TEXTS[entry.text] ?? '');
}

/** A line that starts a list item, heading or copyright notice keeps its own line. */
const KEEP_BREAK = /^\s*([-*•]\s|\(?\d+[.)]\s|\(?[a-zA-Z][.)]\s|#+\s|[-=]{3,}\s*$|Copyright\b|©)/;

/** A wrapped line is close to the wrap width; a shorter one ended on purpose, such as a title. */
const SHORT_LINE = 50;

/**
 * Joins the hard-wrapped lines of each paragraph, so the text wraps to the screen
 * instead of at 80 columns. Blank lines still separate paragraphs, and titles,
 * list items and copyright notices start on a line of their own.
 */
export function reflow(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((paragraph) => {
      const lines = paragraph.split('\n').map((line) => line.trim());
      return lines
        .map((line, index) => {
          if (index === 0) return line;
          const keep = KEEP_BREAK.test(line) || lines[index - 1].length < SHORT_LINE;
          return `${keep ? '\n' : ' '}${line}`;
        })
        .join('')
        .trim();
    })
    .filter((paragraph) => paragraph.length > 0)
    .join('\n\n');
}
