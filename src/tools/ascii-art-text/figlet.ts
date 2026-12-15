/**
 * A reader for FIGlet fonts (FIGfonts, `.flf` files) and a renderer that draws text with them, as the `figlet` command
 * does. The font format is described in FIGlet's `figfont.txt`.
 *
 * Supported: the `flf2a` header with or without its optional print direction, full layout and code tag count fields;
 * comment lines; endmarks; hardblanks; the 102 required characters and code-tagged characters (decimal, octal and
 * hexadecimal codes, negative codes ignored); and horizontal layout by full width, fitting (kerning), controlled
 * smushing with each of the six rules, and universal smushing, with lines broken at word boundaries when a width is
 * given. Left-to-right only: a font's right-to-left print direction is read but not used, and vertical layout (which
 * applies to text of several lines) is not done, so the lines of a banner are stacked as FIGlet does by default.
 */

/** The smushing rules of a font's layout, as bits of its full layout field. */
export const SMUSH_EQUAL = 1;
export const SMUSH_LOWLINE = 2;
export const SMUSH_HIERARCHY = 4;
export const SMUSH_PAIR = 8;
export const SMUSH_BIG_X = 16;
export const SMUSH_HARDBLANK = 32;
/** Fitting (kerning): letters move together until they touch. */
export const LAYOUT_KERN = 64;
/** Smushing: letters move one column further and overlap, by the rules above or, with none of them, universally. */
export const LAYOUT_SMUSH = 128;

export type FigFont = {
  hardblank: string;
  /** Lines in every character. */
  height: number;
  /** Lines from the top of a character to its baseline. */
  baseline: number;
  maxLength: number;
  /** The layout field of FIGlet 2.0 fonts: -1 full width, 0 fitting, or the smushing rules. */
  oldLayout: number;
  /** The layout in the bits above, from the full layout field or, when it is missing, from the old layout. */
  fullLayout: number;
  /** 0 left to right, 1 right to left. */
  printDirection: number;
  comments: string[];
  /** The lines of each character, by code point, with endmarks removed and hardblanks kept. */
  characters: Map<number, string[]>;
};

export class FigFontError extends Error {}

/** The code points of the 102 characters every FIGfont has, in their order in the file. */
export const REQUIRED_CODES: readonly number[] = [
  ...Array.from({ length: 95 }, (_, index) => 32 + index),
  196, // Ä
  214, // Ö
  220, // Ü
  228, // ä
  246, // ö
  252, // ü
  223, // ß
];

function parseNumber(field: string | undefined): number | undefined {
  if (field === undefined || !/^[+-]?\d+$/.test(field)) return undefined;
  return Number(field);
}

/** Reads a code tag: decimal, octal with a leading 0, or hexadecimal with 0x; optionally negative. */
function parseCode(field: string): number | undefined {
  const match = /^([+-]?)(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9]\d*)$/.exec(field);
  if (!match) return undefined;
  const [, sign, digits] = match;
  const value = /^0[xX]/.test(digits)
    ? parseInt(digits.slice(2), 16)
    : digits.length > 1 && digits.startsWith('0')
      ? parseInt(digits.slice(1), 8)
      : parseInt(digits, 10);
  return sign === '-' ? -value : value;
}

/** Removes trailing whitespace and then the endmark: the last character and every copy of it just before it. */
function stripEndmarks(line: string): string {
  let end = line.length;
  while (end > 0 && /\s/.test(line[end - 1])) end--;
  if (end === 0) return '';
  const mark = line[end - 1];
  while (end > 0 && line[end - 1] === mark) end--;
  return line.slice(0, end);
}

/** Reads a FIGfont. Throws `FigFontError` if the header cannot be read. */
export function parseFigFont(text: string): FigFont {
  const lines = text.split(/\r\n|\r|\n/);
  const header = lines[0] ?? '';
  if (!header.startsWith('flf2a') || header.length < 6) throw new FigFontError('Not a FIGlet 2 font (no flf2a header)');
  const hardblank = header[5];
  const fields = header.slice(6).trim().split(/\s+/);
  const [height, baseline, maxLength, oldLayout, commentCount] = fields.slice(0, 5).map(parseNumber);
  if (
    height === undefined ||
    baseline === undefined ||
    maxLength === undefined ||
    oldLayout === undefined ||
    commentCount === undefined
  ) {
    throw new FigFontError('The font header needs a height, baseline, maximum length, layout and comment count');
  }
  const printDirection = parseNumber(fields[5]) ?? 0;
  const givenFullLayout = parseNumber(fields[6]);
  const fullLayout =
    givenFullLayout !== undefined
      ? givenFullLayout
      : oldLayout === 0
        ? LAYOUT_KERN
        : oldLayout < 0
          ? 0
          : (oldLayout & 31) | LAYOUT_SMUSH;

  const rows = Math.max(1, height);
  const comments = lines.slice(1, 1 + Math.max(0, commentCount));
  const characters = new Map<number, string[]>();
  let next = 1 + Math.max(0, commentCount);

  function readCharacter(): string[] | undefined {
    if (next + rows > lines.length) return undefined;
    const glyph = lines.slice(next, next + rows).map(stripEndmarks);
    next += rows;
    return glyph;
  }

  for (const code of REQUIRED_CODES) {
    const glyph = readCharacter();
    if (!glyph) break;
    characters.set(code, glyph);
  }
  if (characters.size === REQUIRED_CODES.length) {
    while (next < lines.length) {
      const tag = lines[next].trim();
      if (tag === '') {
        next++;
        continue;
      }
      next++;
      const code = parseCode(tag.split(/\s+/)[0]);
      const glyph = readCharacter();
      if (code === undefined || !glyph) break;
      // Negative codes are for translation tables, not characters that can be typed.
      if (code >= 0) characters.set(code, glyph);
    }
  }

  return {
    hardblank,
    height: rows,
    baseline,
    maxLength,
    oldLayout,
    fullLayout,
    printDirection,
    comments,
    characters,
  };
}

/** How letters are put next to each other. */
export type LayoutMode = 'default' | 'full' | 'fitted' | 'smushed' | 'universal';

/**
 * The layout bits for a mode. `default` is the font's own layout (as `figlet -s`); `full` is `figlet -W` and `fitted`
 * `figlet -k`; `smushed` adds smushing to the font's rules (as `figlet -S`), so a font without rules smushes
 * universally; `universal` smushes universally whatever the font's rules (as `figlet -o`).
 */
export function layoutBits(font: FigFont, mode: LayoutMode): number {
  switch (mode) {
    case 'default':
      return font.fullLayout & 255;
    case 'full':
      return 0;
    case 'fitted':
      return LAYOUT_KERN;
    case 'smushed':
      return (font.fullLayout & 255) | LAYOUT_SMUSH;
    case 'universal':
      return LAYOUT_SMUSH;
  }
}

/** What the layout bits of a font say, for showing to the user. */
export function describeLayout(bits: number): string {
  if (bits & LAYOUT_SMUSH) {
    const rules = (
      [
        [SMUSH_EQUAL, 'equal character'],
        [SMUSH_LOWLINE, 'underscore'],
        [SMUSH_HIERARCHY, 'hierarchy'],
        [SMUSH_PAIR, 'opposite pair'],
        [SMUSH_BIG_X, 'big X'],
        [SMUSH_HARDBLANK, 'hardblank'],
      ] as const
    )
      .filter(([bit]) => bits & bit)
      .map(([, name]) => name);
    if (rules.length === 0) return 'Smushed universally';
    const list = rules.length === 1 ? rules[0] : `${rules.slice(0, -1).join(', ')} and ${rules[rules.length - 1]}`;
    return `Smushed by the ${list} rule${rules.length === 1 ? '' : 's'}`;
  }
  if (bits & LAYOUT_KERN) return 'Fitted';
  return 'Full width';
}

const HIERARCHY = ['|', '/\\', '[]', '{}', '()', '<>'];

function hierarchyClass(character: string): number {
  return HIERARCHY.findIndex((members) => members.includes(character));
}

/**
 * Smushes two characters that meet, the left one from the line so far and the right one from the next letter, by the
 * rules in `bits`. Returns the character that replaces them, or `undefined` if they cannot be smushed. Blanks always
 * give way to the other character.
 */
export function smushCharacters(left: string, right: string, bits: number, hardblank: string): string | undefined {
  if (left === ' ') return right;
  if (right === ' ') return left;
  if ((bits & LAYOUT_SMUSH) === 0) return undefined;

  if ((bits & 63) === 0) {
    // Universal smushing: the later letter's character wins, but visible characters win over hardblanks.
    if (left === hardblank) return right;
    if (right === hardblank) return left;
    return right;
  }

  if (bits & SMUSH_HARDBLANK && left === hardblank && right === hardblank) return left;
  if (left === hardblank || right === hardblank) return undefined;

  if (bits & SMUSH_EQUAL && left === right) return left;

  if (bits & SMUSH_LOWLINE) {
    if (left === '_' && hierarchyClass(right) >= 0) return right;
    if (right === '_' && hierarchyClass(left) >= 0) return left;
  }

  if (bits & SMUSH_HIERARCHY) {
    const leftClass = hierarchyClass(left);
    const rightClass = hierarchyClass(right);
    if (leftClass >= 0 && rightClass >= 0 && leftClass !== rightClass) {
      return leftClass > rightClass ? left : right;
    }
  }

  if (bits & SMUSH_PAIR) {
    const pair = left + right;
    if (['[]', '][', '{}', '}{', '()', ')('].includes(pair)) return '|';
  }

  if (bits & SMUSH_BIG_X) {
    if (left === '/' && right === '\\') return '|';
    if (left === '\\' && right === '/') return 'Y';
    if (left === '>' && right === '<') return 'X';
  }

  return undefined;
}

export type RenderOptions = {
  layout?: LayoutMode;
  /**
   * The most columns a line may take. Text is broken at spaces to fit, or between letters in a word too long for a
   * line; a single letter wider than this is cut off. Leave out for no limit, when only line breaks in the text break
   * lines.
   */
  maxWidth?: number;
  /** The character drawn for characters the font lacks. Leave out to skip them. */
  placeholder?: string;
};

export type RenderResult = {
  /** The lines of the art, with hardblanks shown as spaces and trailing spaces kept as FIGlet writes them. */
  lines: string[];
  /** Characters the font has no letter for, each once, in the order they were typed. */
  missing: string[];
};

/** Draws text with a FIGfont, as `figlet` with the same layout and width does (`figlet -w` is one more than `maxWidth`). */
export function renderFiglet(font: FigFont, text: string, options: RenderOptions = {}): RenderResult {
  const bits = layoutBits(font, options.layout ?? 'default');
  const limit = options.maxWidth ?? Infinity;
  const { height, hardblank, characters } = font;
  const output: string[] = [];
  const missing: string[] = [];
  const placeholderCode = options.placeholder?.codePointAt(0);
  const placeholder = placeholderCode === undefined ? undefined : characters.get(placeholderCode);

  // The line being built: its rows, its width and the characters in it (to break it at a space).
  let rows: string[] = Array.from({ length: height }, () => '');
  let lineWidth = 0;
  let lineCharacters: number[] = [];
  let currentGlyph: string[] = [];
  let currentWidth = 0;
  let previousWidth = 0;

  function glyphFor(code: number): string[] {
    return characters.get(code) ?? placeholder ?? [];
  }

  function emit(lines: readonly string[]) {
    for (const line of lines) {
      const shown = line.split(hardblank).join(' ');
      output.push(limit === Infinity ? shown : shown.slice(0, limit));
    }
  }

  function clearLine() {
    rows = Array.from({ length: height }, () => '');
    lineWidth = 0;
    lineCharacters = [];
  }

  function printLine() {
    emit(rows);
    clearLine();
  }

  /** Two characters can overlap only if both letters are at least 2 columns wide. */
  function smush(left: string, right: string): string | undefined {
    if (left === ' ') return right;
    if (right === ' ') return left;
    if (previousWidth < 2 || currentWidth < 2) return undefined;
    return smushCharacters(left, right, bits, hardblank);
  }

  /** How many columns the current letter can move into the line. */
  function overlap(): number {
    if ((bits & (LAYOUT_SMUSH | LAYOUT_KERN)) === 0) return 0;
    let most = currentWidth;
    for (let row = 0; row < height; row++) {
      const line = rows[row];
      const glyphRow = currentGlyph[row] ?? '';
      let lineEnd = line.length;
      while (lineEnd > 0 && (lineEnd >= line.length || line[lineEnd] === ' ')) lineEnd--;
      const left = line[lineEnd] ?? '';
      let glyphStart = 0;
      while (glyphRow[glyphStart] === ' ') glyphStart++;
      const right = glyphRow[glyphStart] ?? '';
      let amount = glyphStart + lineWidth - 1 - lineEnd;
      if (left === '' || left === ' ') amount++;
      else if (right !== '' && smush(left, right) !== undefined) amount++;
      most = Math.min(most, amount);
    }
    return most;
  }

  /** Adds a letter to the line; returns false if the line has no room for it. */
  function addCharacter(code: number): boolean {
    previousWidth = currentWidth;
    currentGlyph = glyphFor(code);
    currentWidth = (currentGlyph[0] ?? '').length;
    const amount = overlap();
    if (lineWidth + currentWidth - amount > limit) return false;
    for (let row = 0; row < height; row++) {
      const glyphRow = currentGlyph[row] ?? '';
      const line = rows[row].split('');
      for (let k = 0; k < amount; k++) {
        const column = lineWidth - amount + k;
        if (column < 0) continue;
        const left = line[column] ?? ' ';
        line[column] = smush(left, glyphRow[k] ?? ' ') ?? left;
      }
      rows[row] = line.join('') + glyphRow.slice(amount);
    }
    lineWidth = rows[0].length;
    lineCharacters.push(code);
    return true;
  }

  /** Breaks the line at its last run of spaces: prints what comes before, and starts a new line with what follows. */
  function splitLine() {
    let lastSpace = lineCharacters.length - 1;
    let gotSpace = false;
    let index = lineCharacters.length - 1;
    for (; index >= 0; index--) {
      if (!gotSpace && lineCharacters[index] === 32) {
        gotSpace = true;
        lastSpace = index;
      }
      if (gotSpace && lineCharacters[index] !== 32) break;
    }
    const before = lineCharacters.slice(0, index + 1);
    const after = lineCharacters.slice(lastSpace + 1);
    clearLine();
    for (const code of before) addCharacter(code);
    printLine();
    for (const code of after) addCharacter(code);
  }

  // How the line ends, to know where it can be broken:
  // -1 after a forced break, when following spaces are dropped; 0 empty or only spaces; 1 a word with no break before
  // it; 2 spaces after a word; 3 a word after a break.
  let wordBreak = 0;

  for (const character of text.replace(/\r\n/g, '\n')) {
    let code = character.codePointAt(0)!;
    if (code === 9 || code === 32) code = 32;
    else if (code === 10 || code === 11 || code === 12 || code === 13) code = 10;
    else if (code < 32 || code === 127) continue;
    else if (!characters.has(code)) {
      if (!missing.includes(character)) missing.push(character);
      if (!placeholder) continue;
    }

    let retry: boolean;
    do {
      retry = false;
      if (wordBreak === -1) {
        if (code === 32) break;
        if (code === 10) {
          wordBreak = 0;
          break;
        }
        wordBreak = 0;
      }

      if (code === 10) {
        printLine();
        wordBreak = 0;
      } else if (addCharacter(code)) {
        if (code !== 32) wordBreak = wordBreak >= 2 ? 3 : 1;
        else wordBreak = wordBreak > 0 ? 2 : 0;
      } else if (lineWidth === 0) {
        // A letter wider than the whole line: printed on its own, cut off at the limit.
        emit(currentGlyph);
        wordBreak = -1;
      } else if (code === 32) {
        if (wordBreak === 2) splitLine();
        else printLine();
        wordBreak = -1;
      } else {
        if (wordBreak >= 2) splitLine();
        else printLine();
        wordBreak = wordBreak === 3 ? 1 : 0;
        retry = true;
      }
    } while (retry);
  }

  if (lineWidth !== 0) printLine();
  return { lines: output, missing };
}

/** The art as text to show and copy: trailing spaces removed from each line, and blank lines removed from the end. */
export function artText(lines: readonly string[]): string {
  const trimmed = lines.map((line) => line.trimEnd());
  while (trimmed.length > 0 && trimmed[trimmed.length - 1] === '') trimmed.pop();
  return trimmed.join('\n');
}
