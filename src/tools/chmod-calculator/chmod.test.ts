import {
  describeMode,
  formatChmodSymbolic,
  formatOctal,
  formatSymbolic,
  MAX_MODE,
  parseMode,
  permissionBit,
  SETGID,
  SETUID,
  STICKY,
  withBit,
} from './chmod';

function parsed(input: string): number {
  const result = parseMode(input);
  if (!result.ok) throw new Error(result.error);
  return result.mode;
}

function errorOf(input: string): string | null {
  const result = parseMode(input);
  return result.ok ? null : result.error;
}

/** Applies chmod's symbolic notation the way GNU chmod does, starting from an empty mode. */
function applyChmodSymbolic(text: string): number {
  let mode = 0;
  for (const clause of text.split(',')) {
    const match = /^([ugo]?)([=+])([rwxst]*)$/.exec(clause);
    if (!match) throw new Error(`Cannot read ${clause}`);
    const [, who, op, perms] = match;
    const shift = { u: 6, g: 3, o: 0, '': 0 }[who as 'u' | 'g' | 'o' | ''];
    let bits = 0;
    if (perms.includes('r')) bits |= 4 << shift;
    if (perms.includes('w')) bits |= 2 << shift;
    if (perms.includes('x')) bits |= 1 << shift;
    if (perms.includes('s')) bits |= who === 'u' ? SETUID : SETGID;
    if (perms.includes('t')) bits |= STICKY;
    if (op === '=') mode &= ~((7 << shift) | (who === 'u' ? SETUID : who === 'g' ? SETGID : 0));
    mode |= bits;
  }
  return mode;
}

describe('formatOctal', () => {
  it('writes three digits without special bits', () => {
    expect(formatOctal(0o755)).toBe('755');
    expect(formatOctal(0o644)).toBe('644');
    expect(formatOctal(0o7)).toBe('007');
    expect(formatOctal(0)).toBe('000');
  });

  it('writes four digits with special bits', () => {
    expect(formatOctal(0o4755)).toBe('4755');
    expect(formatOctal(0o1777)).toBe('1777');
    expect(formatOctal(0o2000)).toBe('2000');
    expect(formatOctal(0o7777)).toBe('7777');
  });
});

describe('formatSymbolic', () => {
  it('writes the permissions as ls -l does', () => {
    expect(formatSymbolic(0o755)).toBe('rwxr-xr-x');
    expect(formatSymbolic(0o644)).toBe('rw-r--r--');
    expect(formatSymbolic(0o600)).toBe('rw-------');
    expect(formatSymbolic(0)).toBe('---------');
    expect(formatSymbolic(0o777)).toBe('rwxrwxrwx');
  });

  it('writes special bits as s and t, in capitals when execute is off', () => {
    expect(formatSymbolic(0o4755)).toBe('rwsr-xr-x');
    expect(formatSymbolic(0o4644)).toBe('rwSr--r--');
    expect(formatSymbolic(0o2755)).toBe('rwxr-sr-x');
    expect(formatSymbolic(0o2745)).toBe('rwxr-Sr-x');
    expect(formatSymbolic(0o1777)).toBe('rwxrwxrwt');
    expect(formatSymbolic(0o1776)).toBe('rwxrwxrwT');
    expect(formatSymbolic(0o7000)).toBe('--S--S--T');
    expect(formatSymbolic(0o7777)).toBe('rwsrwsrwt');
  });
});

describe('formatChmodSymbolic', () => {
  it('sets each class exactly', () => {
    expect(formatChmodSymbolic(0o755)).toBe('u=rwx,g=rx,o=rx');
    expect(formatChmodSymbolic(0o640)).toBe('u=rw,g=r,o=');
    expect(formatChmodSymbolic(0)).toBe('u=,g=,o=');
  });

  it('writes setuid and setgid with the owner and group, and the sticky bit as +t', () => {
    expect(formatChmodSymbolic(0o4755)).toBe('u=rwxs,g=rx,o=rx');
    expect(formatChmodSymbolic(0o2770)).toBe('u=rwx,g=rwxs,o=');
    expect(formatChmodSymbolic(0o1777)).toBe('u=rwx,g=rwx,o=rwx,+t');
    expect(formatChmodSymbolic(0o7000)).toBe('u=s,g=s,o=,+t');
  });
});

describe('parseMode', () => {
  it('reads three or four octal digits', () => {
    expect(parsed('755')).toBe(0o755);
    expect(parsed('0755')).toBe(0o755);
    expect(parsed('4755')).toBe(0o4755);
    expect(parsed('000')).toBe(0);
    expect(parsed(' 644 ')).toBe(0o644);
    expect(parseMode('755')).toEqual({ ok: true, mode: 0o755, notation: 'octal', fileType: '' });
  });

  it('reads nine permission characters', () => {
    expect(parsed('rwxr-xr-x')).toBe(0o755);
    expect(parsed('rw-r--r--')).toBe(0o644);
    expect(parsed('rwsr-xr-x')).toBe(0o4755);
    expect(parsed('rwSr--r--')).toBe(0o4644);
    expect(parsed('rwxrwxrwt')).toBe(0o1777);
    expect(parsed('rwxrwxrwT')).toBe(0o1776);
    expect(parseMode('rwxr-xr-x')).toEqual({ ok: true, mode: 0o755, notation: 'symbolic', fileType: '' });
  });

  it('reads a leading file type character and keeps it', () => {
    expect(parseMode('drwxr-xr-x')).toEqual({ ok: true, mode: 0o755, notation: 'symbolic', fileType: 'd' });
    expect(parsed('-rw-r--r--')).toBe(0o644);
    expect(parsed('lrwxrwxrwx')).toBe(0o777);
    for (const type of ['b', 'c', 'p', 's']) expect(parsed(`${type}rw-rw----`)).toBe(0o660);
  });

  it('ignores the marker ls adds for extended attributes or an access control list', () => {
    expect(parsed('drwxr-xr-x@')).toBe(0o755);
    expect(parsed('-rw-r--r--+')).toBe(0o644);
    expect(parsed('-rw-r--r--.')).toBe(0o644);
    expect(parsed('rw-r--r--@')).toBe(0o644);
  });

  it('explains what is wrong', () => {
    expect(errorOf('')).toBe('Type a mode.');
    expect(errorOf('   ')).toBe('Type a mode.');
    expect(errorOf('75')).toBe('An octal mode has 3 or 4 digits.');
    expect(errorOf('07555')).toBe('An octal mode has 3 or 4 digits.');
    expect(errorOf('789')).toBe('Octal digits go from 0 to 7.');
    expect(errorOf('rwx')).toBe(
      'Type 3 or 4 octal digits, or 9 or 10 characters as ls -l prints them, such as rwxr-xr-x.',
    );
    expect(errorOf('xrwxr-xr-x')).toBe('"x" is not a file type. ls -l prints one of - d l b c p s.');
    expect(errorOf('rwxr-xr-z')).toBe('Character 9 is "z", but must be "x", "t", "T" or "-".');
    expect(errorOf('wwxr-xr-x')).toBe('Character 1 is "w", but must be "r" or "-".');
    expect(errorOf('drwtr-xr-x')).toBe('Character 4 is "t", but must be "x", "s", "S" or "-".');
    expect(errorOf('drwxrwxr-')).toBe('With the file type first, ls -l prints 10 characters.');
    expect(errorOf('RWXR-XR-X')).toBe('Character 1 is "R", but must be "r" or "-".');
  });
});

describe('round trips', () => {
  const modes = Array.from({ length: MAX_MODE + 1 }, (_, mode) => mode);

  it('reads every mode back from its octal form', () => {
    for (const mode of modes) expect(parsed(formatOctal(mode))).toBe(mode);
  });

  it('reads every mode back from its ls -l form, with and without a file type', () => {
    for (const mode of modes) {
      const symbolic = formatSymbolic(mode);
      expect(symbolic).toHaveLength(9);
      expect(parsed(symbolic)).toBe(mode);
      expect(parsed(`-${symbolic}`)).toBe(mode);
    }
  });

  it('gives every mode a chmod symbolic form that sets it', () => {
    for (const mode of modes) expect(applyChmodSymbolic(formatChmodSymbolic(mode))).toBe(mode);
  });

  it('builds every mode from its bits', () => {
    for (const mode of modes) {
      let built = 0;
      for (const who of ['owner', 'group', 'others'] as const) {
        for (const access of ['read', 'write', 'execute'] as const) {
          const bit = permissionBit(who, access);
          built = withBit(built, bit, (mode & bit) !== 0);
        }
      }
      for (const bit of [SETUID, SETGID, STICKY]) built = withBit(built, bit, (mode & bit) !== 0);
      expect(built).toBe(mode);
      expect(withBit(mode, SETUID, false) & SETUID).toBe(0);
    }
  });
});

describe('permissionBit', () => {
  it('places each bit', () => {
    expect(permissionBit('owner', 'read')).toBe(0o400);
    expect(permissionBit('group', 'write')).toBe(0o20);
    expect(permissionBit('others', 'execute')).toBe(0o1);
  });
});

describe('describeMode', () => {
  it('groups classes of user that have the same access', () => {
    expect(describeMode(0o755)).toEqual(['Owner can read, write and run; group and others can read and run.']);
    expect(describeMode(0o644)).toEqual(['Owner can read and write; group and others can read.']);
    expect(describeMode(0o750)).toEqual(['Owner can read, write and run; group can read and run; others have no access.']);
    expect(describeMode(0o770)).toEqual(['Owner and group can read, write and run; others have no access.']);
    expect(describeMode(0o707)).toEqual(['Owner and others can read, write and run; group has no access.']);
    expect(describeMode(0o777)).toEqual(['Everyone can read, write and run.']);
    expect(describeMode(0)).toEqual(['Everyone has no access.']);
    expect(describeMode(0o400)).toEqual(['Owner can read; group and others have no access.']);
  });

  it('explains special bits', () => {
    expect(describeMode(0o4755)[1]).toBe('Setuid: the program runs as its owner.');
    expect(describeMode(0o4644)[1]).toBe('Setuid is set but does nothing, because the owner cannot run the file.');
    expect(describeMode(0o2775)[1]).toBe(
      'Setgid: the program runs as its group, and new files in a directory take its group.',
    );
    expect(describeMode(0o1777)).toEqual([
      'Everyone can read, write and run.',
      'Sticky: in a directory, only the owner of a file (or of the directory) can delete or rename it.',
    ]);
    expect(describeMode(0o7777)).toHaveLength(4);
  });
});
