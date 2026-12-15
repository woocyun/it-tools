/**
 * Unix file permissions as a mode number from 0 to 0o7777: the nine read, write
 * and execute bits for owner, group and others, and above them the setuid, setgid
 * and sticky bits.
 */

export const SETUID = 0o4000;
export const SETGID = 0o2000;
export const STICKY = 0o1000;
export const MAX_MODE = 0o7777;

export type Who = 'owner' | 'group' | 'others';
export type Access = 'read' | 'write' | 'execute';

export const WHO: readonly Who[] = ['owner', 'group', 'others'];
export const ACCESS: readonly Access[] = ['read', 'write', 'execute'];

/** The bit for one kind of access by one class of user. */
export function permissionBit(who: Who, access: Access): number {
  const shift = { owner: 6, group: 3, others: 0 }[who];
  const value = { read: 4, write: 2, execute: 1 }[access];
  return value << shift;
}

/** The mode with `bit` set or cleared. */
export function withBit(mode: number, bit: number, on: boolean): number {
  return on ? mode | bit : mode & ~bit;
}

/** The mode in octal: three digits, or four when a special bit is set. */
export function formatOctal(mode: number): string {
  const digits = mode.toString(8);
  return digits.padStart(mode > 0o777 ? 4 : 3, '0');
}

/** The nine permission characters as `ls -l` prints them, such as `rwxr-xr-x`. */
export function formatSymbolic(mode: number): string {
  const has = (bit: number) => (mode & bit) !== 0;
  const special = (execute: boolean, set: boolean, letter: 's' | 't') =>
    set ? (execute ? letter : letter.toUpperCase()) : execute ? 'x' : '-';
  return [
    has(0o400) ? 'r' : '-',
    has(0o200) ? 'w' : '-',
    special(has(0o100), has(SETUID), 's'),
    has(0o40) ? 'r' : '-',
    has(0o20) ? 'w' : '-',
    special(has(0o10), has(SETGID), 's'),
    has(0o4) ? 'r' : '-',
    has(0o2) ? 'w' : '-',
    special(has(0o1), has(STICKY), 't'),
  ].join('');
}

/**
 * The mode in chmod's symbolic notation, such as `u=rwx,g=rx,o=rx`. Setuid and
 * setgid are written as `s` with the owner and group. The sticky bit is added as
 * `+t`, because BSD and macOS chmod ignore `t` when it is given for others only.
 */
export function formatChmodSymbolic(mode: number): string {
  const letters = (shift: number) =>
    ['r', 'w', 'x'].filter((_, index) => (mode & ((4 >> index) << shift)) !== 0).join('');
  const parts = [
    `u=${letters(6)}${mode & SETUID ? 's' : ''}`,
    `g=${letters(3)}${mode & SETGID ? 's' : ''}`,
    `o=${letters(0)}`,
  ];
  if (mode & STICKY) parts.push('+t');
  return parts.join(',');
}

export type ParseResult =
  | { ok: true; mode: number; notation: 'octal' | 'symbolic'; fileType: string }
  | { ok: false; error: string };

/** File type characters `ls -l` prints before the permissions. */
const FILE_TYPES = '-bcdlps';

/**
 * Reads a mode written in octal (3 or 4 digits) or as `ls -l` prints it (9
 * permission characters, optionally after the file type character and before a
 * `@`, `+` or `.` that marks extended attributes or an access control list).
 * `fileType` is the file type character that was typed, or an empty string.
 */
export function parseMode(input: string): ParseResult {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'Type a mode.' };

  if (/^\d+$/.test(text)) {
    if (/[89]/.test(text)) return { ok: false, error: 'Octal digits go from 0 to 7.' };
    if (text.length < 3 || text.length > 4) return { ok: false, error: 'An octal mode has 3 or 4 digits.' };
    return { ok: true, mode: parseInt(text, 8), notation: 'octal', fileType: '' };
  }

  let chars = text;
  // A valid string never ends in one of these, so the marker can always be dropped.
  if ((chars.length === 10 || chars.length === 11) && /[@+.]$/.test(chars)) chars = chars.slice(0, -1);
  let fileType = '';
  if (chars.length === 10) {
    fileType = chars[0];
    if (!FILE_TYPES.includes(fileType)) {
      return { ok: false, error: `"${fileType}" is not a file type. ls -l prints one of - d l b c p s.` };
    }
    chars = chars.slice(1);
  }
  if (chars.length !== 9) {
    return {
      ok: false,
      error: 'Type 3 or 4 octal digits, or 9 or 10 characters as ls -l prints them, such as rwxr-xr-x.',
    };
  }

  const offset = fileType ? 1 : 0;
  let mode = 0;
  for (let index = 0; index < 9; index++) {
    const char = chars[index];
    const shift = 6 - 3 * Math.floor(index / 3);
    const slot = index % 3;
    const allowed = slot === 0 ? 'r' : slot === 1 ? 'w' : index === 8 ? 'xtT' : 'xsS';
    if (char === '-') continue;
    if (!allowed.includes(char)) {
      if (index === 0 && !fileType && FILE_TYPES.includes(char)) {
        return { ok: false, error: 'With the file type first, ls -l prints 10 characters.' };
      }
      const options = [...allowed, '-'].map((option) => `"${option}"`);
      const list = `${options.slice(0, -1).join(', ')} or ${options[options.length - 1]}`;
      return { ok: false, error: `Character ${index + 1 + offset} is "${char}", but must be ${list}.` };
    }
    if (char === 'r' || char === 'w' || char === 'x' || char === 's' || char === 't') {
      mode |= (4 >> slot) << shift;
    }
    if (char === 's' || char === 'S') mode |= index === 2 ? SETUID : SETGID;
    if (char === 't' || char === 'T') mode |= STICKY;
  }
  return { ok: true, mode, notation: 'symbolic', fileType };
}

const WHO_NAMES: Record<Who, string> = { owner: 'owner', group: 'group', others: 'others' };
const ACCESS_WORDS: Record<Access, string> = { read: 'read', write: 'write', execute: 'run' };

function list(words: string[]): string {
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * What the mode allows, in words: one sentence for the read, write and execute
 * bits, grouping classes of user that have the same access, and one for each
 * special bit that is set.
 */
export function describeMode(mode: number): string[] {
  const groups: { who: Who[]; access: Access[] }[] = [];
  for (const who of WHO) {
    const access = ACCESS.filter((kind) => (mode & permissionBit(who, kind)) !== 0);
    const same = groups.find((group) => group.access.join() === access.join());
    if (same) same.who.push(who);
    else groups.push({ who: [who], access });
  }
  const clauses = groups.map(({ who, access }) => {
    const subject = who.length === 3 ? 'everyone' : list(who.map((name) => WHO_NAMES[name]));
    const plural = who.length === 2 || (who.length === 1 && who[0] === 'others');
    if (access.length === 0) return `${subject} ${plural ? 'have' : 'has'} no access`;
    return `${subject} can ${list(access.map((kind) => ACCESS_WORDS[kind]))}`;
  });
  const sentences = [`${capitalize(clauses.join('; '))}.`];

  if (mode & SETUID) {
    sentences.push(
      mode & 0o100
        ? 'Setuid: the program runs as its owner.'
        : 'Setuid is set but does nothing, because the owner cannot run the file.',
    );
  }
  if (mode & SETGID) {
    sentences.push(
      mode & 0o10
        ? 'Setgid: the program runs as its group, and new files in a directory take its group.'
        : 'Setgid: new files in a directory take its group.',
    );
  }
  if (mode & STICKY) {
    sentences.push('Sticky: in a directory, only the owner of a file (or of the directory) can delete or rename it.');
  }
  return sentences;
}
