import { percentDecode, percentEncode } from '@/encoding/percent';

import {
  DEFAULT_PERIOD,
  normalizeSecret,
  parseCounter,
  parsePeriod,
  parseSecret,
  type OtpAlgorithm,
  type OtpDigits,
  type OtpType,
} from './otp';

/** Everything an `otpauth://` link carries. */
export type OtpSettings = {
  type: OtpType;
  /** Base32, uppercase, with no spaces or padding. */
  secret: string;
  algorithm: OtpAlgorithm;
  digits: OtpDigits;
  /** Seconds per code. Used by TOTP. */
  period: number;
  /** Used by HOTP. */
  counter: number;
  issuer: string;
  account: string;
};

export type OtpauthResult = { ok: true; settings: OtpSettings } | { ok: false; error: string };

/** The names the Key Uri Format gives the algorithms. */
const URI_ALGORITHMS: Record<OtpAlgorithm, string> = {
  'SHA-1': 'SHA1',
  'SHA-256': 'SHA256',
  'SHA-512': 'SHA512',
};

function algorithmFromUri(value: string): OtpAlgorithm | null {
  const name = value.toUpperCase().replace('-', '');
  for (const [algorithm, uriName] of Object.entries(URI_ALGORITHMS)) {
    if (uriName === name) return algorithm as OtpAlgorithm;
  }
  return null;
}

const fail = (error: string): OtpauthResult => ({ ok: false, error });

/** Whether the text looks like an `otpauth://` link, so it can be told apart from a secret. */
export function isOtpauthUri(text: string): boolean {
  return /^\s*otpauth:/i.test(text);
}

/**
 * Reads an `otpauth://totp/...` or `otpauth://hotp/...` link (the Key Uri
 * Format of Google Authenticator):
 *
 *     otpauth://totp/Issuer:account?secret=BASE32&issuer=Issuer&algorithm=SHA1&digits=6&period=30
 *
 * Only `secret` is required. The issuer parameter wins over the one in the
 * label. A `+` in a parameter is read as a space, as forms write it.
 */
export function parseOtpauthUri(input: string): OtpauthResult {
  const match = /^otpauth:\/\/([^/?#]*)\/?([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(input.trim());
  if (match === null) return fail('Not an otpauth:// link. It starts with otpauth://totp/ or otpauth://hotp/.');
  const [, rawType, rawLabel, rawQuery = ''] = match;

  const type = rawType.toLowerCase();
  if (type !== 'totp' && type !== 'hotp') {
    return fail(`The link's type is "${rawType}"; only totp and hotp are supported.`);
  }

  const label = percentDecode(rawLabel);
  if (!label.ok) return fail(`The link's label: ${label.error}`);
  const colon = label.value.indexOf(':');
  const labelIssuer = colon === -1 ? '' : label.value.slice(0, colon).trim();
  const account = (colon === -1 ? label.value : label.value.slice(colon + 1)).trim();

  const params = new Map<string, string>();
  for (const pair of rawQuery.split('&')) {
    if (pair === '') continue;
    const equals = pair.indexOf('=');
    const name = (equals === -1 ? pair : pair.slice(0, equals)).toLowerCase();
    const value = percentDecode(equals === -1 ? '' : pair.slice(equals + 1), true);
    if (!value.ok) return fail(`The ${name} parameter: ${value.error}`);
    if (!params.has(name)) params.set(name, value.value);
  }

  const secretText = params.get('secret');
  if (secretText === undefined || secretText.trim() === '') return fail('The link has no secret.');
  const secret = parseSecret(secretText);
  if (!secret.ok) return fail(`The link's secret: ${secret.error}`);

  let algorithm: OtpAlgorithm = 'SHA-1';
  const algorithmText = params.get('algorithm');
  if (algorithmText !== undefined) {
    const found = algorithmFromUri(algorithmText);
    if (found === null) return fail(`The algorithm "${algorithmText}" is not supported; use SHA1, SHA256 or SHA512.`);
    algorithm = found;
  }

  let digits: OtpDigits = 6;
  const digitsText = params.get('digits');
  if (digitsText !== undefined) {
    if (digitsText !== '6' && digitsText !== '8') {
      return fail(`Codes of ${digitsText} digits are not supported; use 6 or 8.`);
    }
    digits = digitsText === '6' ? 6 : 8;
  }

  let period = DEFAULT_PERIOD;
  const periodText = params.get('period');
  if (type === 'totp' && periodText !== undefined) {
    const parsed = parsePeriod(periodText);
    if (!parsed.ok) return fail(parsed.error);
    period = parsed.value;
  }

  let counter = 0;
  const counterText = params.get('counter');
  if (type === 'hotp' && counterText !== undefined) {
    const parsed = parseCounter(counterText);
    if (!parsed.ok) return fail(parsed.error);
    counter = parsed.value;
  }

  return {
    ok: true,
    settings: {
      type,
      secret: normalizeSecret(secretText),
      algorithm,
      digits,
      period,
      counter,
      issuer: (params.get('issuer') ?? labelIssuer).trim(),
      account,
    },
  };
}

/**
 * Writes the `otpauth://` link for the settings. The label is
 * `Issuer:account`, or the account alone with no issuer, and the issuer is
 * repeated as a parameter, as the Key Uri Format recommends.
 */
export function buildOtpauthUri(settings: OtpSettings): string {
  const issuer = settings.issuer.trim();
  const account = settings.account.trim();
  const encode = (text: string) => percentEncode(text, 'component');
  const label = issuer === '' ? encode(account) : `${encode(issuer)}:${encode(account)}`;
  const params = [`secret=${normalizeSecret(settings.secret)}`];
  if (issuer !== '') params.push(`issuer=${encode(issuer)}`);
  params.push(`algorithm=${URI_ALGORITHMS[settings.algorithm]}`, `digits=${settings.digits}`);
  params.push(settings.type === 'totp' ? `period=${settings.period}` : `counter=${settings.counter}`);
  return `otpauth://${settings.type}/${label}?${params.join('&')}`;
}
