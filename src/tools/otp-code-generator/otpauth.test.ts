import { buildOtpauthUri, isOtpauthUri, parseOtpauthUri, type OtpSettings } from './otpauth';

function settingsOf(uri: string): OtpSettings {
  const result = parseOtpauthUri(uri);
  if (!result.ok) throw new Error(`Expected "${uri}" to parse, got: ${result.error}`);
  return result.settings;
}

function errorOf(uri: string): string {
  const result = parseOtpauthUri(uri);
  if (result.ok) throw new Error(`Expected an error for "${uri}"`);
  return result.error;
}

const EXAMPLE: OtpSettings = {
  type: 'totp',
  secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
  algorithm: 'SHA-1',
  digits: 6,
  period: 30,
  counter: 0,
  issuer: 'Example',
  account: 'alice@example.com',
};

describe('parseOtpauthUri', () => {
  it('reads the example from the Key Uri Format', () => {
    expect(
      settingsOf(
        'otpauth://totp/Example:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example',
      ),
    ).toEqual({ ...EXAMPLE, secret: 'JBSWY3DPEHPK3PXP' });
  });

  it('reads every parameter', () => {
    expect(
      settingsOf(
        'otpauth://totp/ACME%20Co:john.doe@example.com?secret=gezdgnbvgy3tqojqgezdgnbvgy3tqojq' +
          '&issuer=ACME%20Co&algorithm=SHA512&digits=8&period=60',
      ),
    ).toEqual({
      ...EXAMPLE,
      algorithm: 'SHA-512',
      digits: 8,
      period: 60,
      issuer: 'ACME Co',
      account: 'john.doe@example.com',
    });
  });

  it('reads an HOTP link with its counter', () => {
    expect(settingsOf('otpauth://hotp/Example:alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&counter=42')).toEqual({
      ...EXAMPLE,
      type: 'hotp',
      counter: 42,
      account: 'alice',
    });
    expect(settingsOf('otpauth://hotp/alice?secret=MZXW6YQ').counter).toBe(0);
  });

  it('fills in the defaults', () => {
    expect(settingsOf('otpauth://totp/?secret=MZXW6YQ')).toEqual({
      ...EXAMPLE,
      secret: 'MZXW6YQ',
      issuer: '',
      account: '',
    });
  });

  it('takes the issuer from the label when there is no parameter', () => {
    expect(settingsOf('otpauth://totp/Example:%20alice?secret=MZXW6YQ')).toMatchObject({
      issuer: 'Example',
      account: 'alice',
    });
    expect(settingsOf('otpauth://totp/Example%3Aalice?secret=MZXW6YQ')).toMatchObject({
      issuer: 'Example',
      account: 'alice',
    });
  });

  it('prefers the issuer parameter to the label', () => {
    expect(settingsOf('otpauth://totp/Old:alice?secret=MZXW6YQ&issuer=New').issuer).toBe('New');
  });

  it('is lenient about case, spacing, padding and plus signs', () => {
    expect(
      settingsOf('  OTPAUTH://TOTP/Example:alice?SECRET=mzxw%206yq%3D&Algorithm=sha256&issuer=Big+Co  '),
    ).toMatchObject({ secret: 'MZXW6YQ', algorithm: 'SHA-256', issuer: 'Big Co' });
    expect(settingsOf('otpauth://totp/a?secret=MZXW6YQ&algorithm=SHA-1').algorithm).toBe('SHA-1');
  });

  it('ignores parameters it does not know and a fragment', () => {
    expect(settingsOf('otpauth://totp/a?secret=MZXW6YQ&image=https%3A%2F%2Fexample.com%2Fa.png#x').secret).toBe(
      'MZXW6YQ',
    );
  });

  it('uses the first of a repeated parameter', () => {
    expect(settingsOf('otpauth://totp/a?secret=MZXW6YQ&secret=MY').secret).toBe('MZXW6YQ');
  });

  it('ignores the period of an HOTP link and the counter of a TOTP link', () => {
    expect(settingsOf('otpauth://hotp/a?secret=MZXW6YQ&period=x').period).toBe(30);
    expect(settingsOf('otpauth://totp/a?secret=MZXW6YQ&counter=x').counter).toBe(0);
  });

  it('explains what is wrong', () => {
    expect(errorOf('https://example.com')).toBe(
      'Not an otpauth:// link. It starts with otpauth://totp/ or otpauth://hotp/.',
    );
    expect(errorOf('otpauth://steam/a?secret=MZXW6YQ')).toBe(
      'The link\'s type is "steam"; only totp and hotp are supported.',
    );
    expect(errorOf('otpauth://totp/a?issuer=Example')).toBe('The link has no secret.');
    expect(errorOf('otpauth://totp/a?secret=')).toBe('The link has no secret.');
    expect(errorOf('otpauth://totp/a?secret=MZXW1YQ')).toBe('The link\'s secret: Not Base32: "1" at position 5.');
    expect(errorOf('otpauth://totp/a?secret=MZXW6YQ&algorithm=MD5')).toBe(
      'The algorithm "MD5" is not supported; use SHA1, SHA256 or SHA512.',
    );
    expect(errorOf('otpauth://totp/a?secret=MZXW6YQ&digits=7')).toBe(
      'Codes of 7 digits are not supported; use 6 or 8.',
    );
    expect(errorOf('otpauth://totp/a?secret=MZXW6YQ&period=0')).toBe('The period is from 1 to 3600 seconds.');
    expect(errorOf('otpauth://hotp/a?secret=MZXW6YQ&counter=-1')).toBe('The counter is a whole number from 0.');
    expect(errorOf('otpauth://totp/a%ZZ?secret=MZXW6YQ')).toMatch(/^The link's label: "%ZZ" at position 2/);
    expect(errorOf('otpauth://totp/a?secret=MZXW6YQ&issuer=%E9')).toMatch(/^The issuer parameter: %E9/);
  });
});

describe('isOtpauthUri', () => {
  it('tells a link from a secret', () => {
    expect(isOtpauthUri(' otpauth://totp/a?secret=MZXW6YQ')).toBe(true);
    expect(isOtpauthUri('OTPAUTH://totp')).toBe(true);
    expect(isOtpauthUri('MZXW6YQ')).toBe(false);
  });
});

describe('buildOtpauthUri', () => {
  it('writes a TOTP link with the issuer in the label and as a parameter', () => {
    expect(buildOtpauthUri(EXAMPLE)).toBe(
      'otpauth://totp/Example:alice%40example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' +
        '&issuer=Example&algorithm=SHA1&digits=6&period=30',
    );
  });

  it('writes an HOTP link with its counter', () => {
    expect(buildOtpauthUri({ ...EXAMPLE, type: 'hotp', counter: 7, algorithm: 'SHA-256', digits: 8 })).toBe(
      'otpauth://hotp/Example:alice%40example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' +
        '&issuer=Example&algorithm=SHA256&digits=8&counter=7',
    );
  });

  it('escapes spaces and colons, and leaves out an empty issuer', () => {
    expect(buildOtpauthUri({ ...EXAMPLE, issuer: 'ACME: Co', account: 'john doe' })).toBe(
      'otpauth://totp/ACME%3A%20Co:john%20doe?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' +
        '&issuer=ACME%3A%20Co&algorithm=SHA1&digits=6&period=30',
    );
    expect(buildOtpauthUri({ ...EXAMPLE, issuer: ' ', account: 'alice' })).toBe(
      'otpauth://totp/alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&algorithm=SHA1&digits=6&period=30',
    );
  });

  it('writes the secret without spaces or padding', () => {
    expect(buildOtpauthUri({ ...EXAMPLE, secret: 'mzxw 6yq=' })).toContain('?secret=MZXW6YQ&');
  });

  it('round-trips through parseOtpauthUri', () => {
    const variants: OtpSettings[] = [
      EXAMPLE,
      { ...EXAMPLE, issuer: 'ACME Co & Sons', account: 'j:doe+1@example.com' },
      { ...EXAMPLE, issuer: '', account: 'solo' },
      { ...EXAMPLE, type: 'hotp', counter: 123456, algorithm: 'SHA-512', digits: 8 },
      { ...EXAMPLE, period: 60, algorithm: 'SHA-256' },
    ];
    for (const settings of variants) {
      expect(settingsOf(buildOtpauthUri(settings))).toEqual(settings);
    }
  });
});
