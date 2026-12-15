import { graphemes } from '@/text/graphemes';

/** How the hidden part is written. */
export type MaskLength =
  /** One mask character for each hidden character, so the shape and length stay the same. */
  | 'original'
  /** Always the same number of mask characters, so the length of the hidden part is not revealed. */
  | 'fixed';

export type ObfuscateOptions = {
  /** Characters left visible at the start. */
  keepStart: number;
  /** Characters left visible at the end. */
  keepEnd: number;
  /** The character written in place of each hidden one. Only its first character is used; empty means `*`. */
  mask: string;
  /** Leaves spaces, line breaks and `-` `.` `@` `:` `/` as they are, and does not count them as characters. */
  keepSeparators: boolean;
  length: MaskLength;
  /** Number of mask characters when `length` is `fixed`. */
  fixedCount: number;
  /** Leaves everything from the last `@` on visible, and hides only the name before it. */
  keepEmailDomain: boolean;
  /** Obfuscates each line on its own, keeping the line breaks. */
  eachLine: boolean;
};

export const defaultOptions: ObfuscateOptions = {
  keepStart: 4,
  keepEnd: 4,
  mask: '*',
  keepSeparators: false,
  length: 'original',
  fixedCount: 8,
  keepEmailDomain: false,
  eachLine: true,
};

export type PresetId = 'api-key' | 'card' | 'email' | 'phone';

/** Options each preset sets. The mask character and line handling are left as they are. */
export const PRESETS: Record<PresetId, Omit<ObfuscateOptions, 'mask' | 'eachLine'>> = {
  'api-key': {
    keepStart: 4,
    keepEnd: 4,
    keepSeparators: false,
    length: 'original',
    fixedCount: 8,
    keepEmailDomain: false,
  },
  card: { keepStart: 0, keepEnd: 4, keepSeparators: true, length: 'original', fixedCount: 8, keepEmailDomain: false },
  email: { keepStart: 1, keepEnd: 0, keepSeparators: false, length: 'original', fixedCount: 8, keepEmailDomain: true },
  phone: { keepStart: 0, keepEnd: 2, keepSeparators: true, length: 'original', fixedCount: 8, keepEmailDomain: false },
};

/** Applies a preset on top of the current options. */
export function applyPreset(options: ObfuscateOptions, preset: PresetId): ObfuscateOptions {
  return { ...options, ...PRESETS[preset] };
}

/** The preset whose settings the options match, if any. */
export function matchingPreset(options: ObfuscateOptions): PresetId | undefined {
  return (Object.keys(PRESETS) as PresetId[]).find((id) => {
    const preset = PRESETS[id];
    return (Object.keys(preset) as (keyof typeof preset)[]).every(
      (key) =>
        // The mask count does not matter while the length is the original one.
        (key === 'fixedCount' && options.length === 'original') || options[key] === preset[key],
    );
  });
}

export type ObfuscateResult = {
  text: string;
  /** Characters hidden, not counting kept separators. */
  hidden: number;
  /** Characters left visible, not counting kept separators. */
  shown: number;
  /**
   * Parts (lines, or the whole text) too short to keep the visible characters asked for and still hide
   * something. These are hidden completely.
   */
  tooShort: number;
};

const SEPARATOR = /^[\s\-.@:/]+$/u;

/** The mask character to use: the first character of `mask`, or `*` when it is empty. */
export function maskCharacter(mask: string): string {
  return graphemes(mask)[0] ?? '*';
}

/** Hides most of `text`, leaving the first and last few characters visible. Live, for display only. */
export function obfuscate(text: string, options: ObfuscateOptions): ObfuscateResult {
  const parts = options.eachLine ? text.split(/(\r\n|\n|\r)/) : [text];
  const result: ObfuscateResult = { text: '', hidden: 0, shown: 0, tooShort: 0 };
  parts.forEach((part, index) => {
    // With each line on its own, the odd parts are the line breaks between them.
    if (options.eachLine && index % 2 === 1) {
      result.text += part;
      return;
    }
    const line = obfuscatePart(part, options);
    result.text += line.text;
    result.hidden += line.hidden;
    result.shown += line.shown;
    result.tooShort += line.tooShort;
  });
  return result;
}

function obfuscatePart(text: string, options: ObfuscateOptions): ObfuscateResult {
  if (options.keepEmailDomain) {
    const at = text.lastIndexOf('@');
    if (at >= 0) {
      const name = obfuscateString(text.slice(0, at), options);
      return { ...name, text: name.text + text.slice(at) };
    }
  }
  return obfuscateString(text, options);
}

function obfuscateString(text: string, options: ObfuscateOptions): ObfuscateResult {
  const characters = graphemes(text);
  // Indices of the characters that count: all of them, or all but the kept separators.
  const counted: number[] = [];
  characters.forEach((character, index) => {
    if (!options.keepSeparators || !SEPARATOR.test(character)) counted.push(index);
  });
  const total = counted.length;
  if (total === 0) return { text, hidden: 0, shown: 0, tooShort: 0 };

  let keepStart = Math.max(0, Math.floor(options.keepStart));
  let keepEnd = Math.max(0, Math.floor(options.keepEnd));
  const tooShort = keepStart + keepEnd >= total;
  if (tooShort) {
    keepStart = 0;
    keepEnd = 0;
  }
  const hidden = total - keepStart - keepEnd;
  const mask = maskCharacter(options.mask);

  // The hidden characters run from the first counted one after the visible start to the last one before the
  // visible end. Separators inside that run are kept or masked; those outside it are left as they are.
  const firstHidden = counted[keepStart];
  const lastHidden = counted[total - keepEnd - 1];
  let middle: string;
  if (options.length === 'fixed') {
    middle = mask.repeat(Math.max(1, Math.floor(options.fixedCount)));
  } else {
    middle = characters
      .slice(firstHidden, lastHidden + 1)
      .map((character) => (options.keepSeparators && SEPARATOR.test(character) ? character : mask))
      .join('');
  }
  return {
    text: characters.slice(0, firstHidden).join('') + middle + characters.slice(lastHidden + 1).join(''),
    hidden,
    shown: keepStart + keepEnd,
    tooShort: tooShort ? 1 : 0,
  };
}
