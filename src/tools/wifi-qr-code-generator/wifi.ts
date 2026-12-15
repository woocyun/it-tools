import { utf8Encode } from '@/encoding/utf8';

/*
 * The text of a Wi-Fi QR code, as described under "Wi-Fi Network config (Android, iOS 11+)" on the
 * ZXing project's "Barcode Contents" wiki page (https://github.com/zxing/zxing/wiki/Barcode-Contents):
 *
 *   WIFI:T:WPA;S:mynetwork;P:mypass;;
 *
 * - T is the security, WPA or WEP, or nopass for an open network, which has no P.
 * - H:true marks a hidden network.
 * - A backslash, semicolon, comma, double quote or colon in a value is escaped with a backslash.
 * - A name or password that could be read as hexadecimal is written in double quotes.
 */

export type Security = 'wpa' | 'wep' | 'none';

export const SECURITY_OPTIONS: readonly { value: Security; label: string }[] = [
  { value: 'wpa', label: 'WPA' },
  { value: 'wep', label: 'WEP' },
  { value: 'none', label: 'None' },
];

export type WifiNetwork = {
  ssid: string;
  security: Security;
  /** Ignored when `security` is `none`. */
  password: string;
  hidden: boolean;
};

/**
 * Whether a value can be encoded. `incomplete` is input that typing more can still make
 * valid, such as a password that is too short; `invalid` is input that only editing can fix.
 */
export type Check = { status: 'ok' } | { status: 'incomplete' | 'invalid'; message: string };

/** `masked` is `text` with the password written as dots, to show while the password is hidden. */
export type WifiResult =
  | { ok: true; text: string; masked: string }
  | ({ ok: false } & Exclude<Check, { status: 'ok' }>);

/** Stands for the password in `masked`. */
export const PASSWORD_MASK = '\u2022'.repeat(8);

/** The most bytes in a network name (IEEE 802.11). */
export const SSID_MAX_BYTES = 32;

const OK: Check = { status: 'ok' };
const HEX = /^[0-9A-Fa-f]+$/;
const PRINTABLE_ASCII = /^[\x20-\x7E]*$/;

function isHex(value: string): boolean {
  return HEX.test(value);
}

export function checkSsid(ssid: string): Check {
  if (ssid === '') return { status: 'incomplete', message: 'Enter the name of the network.' };
  const bytes = utf8Encode(ssid).length;
  if (bytes > SSID_MAX_BYTES) {
    return {
      status: 'invalid',
      message: `The name is ${bytes} bytes long. A network name holds up to ${SSID_MAX_BYTES} bytes of UTF-8.`,
    };
  }
  return OK;
}

export function checkPassword(security: Security, password: string): Check {
  if (security === 'none') return OK;
  if (password === '') return { status: 'incomplete', message: 'Enter the password.' };
  const name = security === 'wpa' ? 'WPA' : 'WEP';
  if (!PRINTABLE_ASCII.test(password)) {
    return {
      status: 'invalid',
      message: `A ${name} password can only hold printable ASCII: unaccented letters, digits, spaces and symbols.`,
    };
  }
  const { length } = password;

  if (security === 'wpa') {
    // A passphrase of 8 to 63 characters, or the key itself as 64 hexadecimal digits (IEEE 802.11i).
    const lengths = 'A WPA password has 8 to 63 characters, or is a key of 64 hexadecimal digits.';
    if (length < 8) return { status: 'incomplete', message: lengths };
    if (length < 64 || (length === 64 && isHex(password))) return OK;
    return { status: 'invalid', message: lengths };
  }

  // A 40-bit or 104-bit key, as 5 or 13 characters or as 10 or 26 hexadecimal digits.
  const lengths = 'A WEP key is 5 or 13 characters, or 10 or 26 hexadecimal digits.';
  if (length === 5 || length === 13) return OK;
  if ((length === 10 || length === 26) && isHex(password)) return OK;
  return { status: length < 26 ? 'incomplete' : 'invalid', message: lengths };
}

/** Escapes the characters that the format uses as separators, and the backslash itself. */
export function escapeValue(value: string): string {
  return value.replace(/[\\;,":]/g, (character) => `\\${character}`);
}

/**
 * Writes a value, in double quotes when it is made only of hexadecimal digits, so that scanners
 * read it as text. `isKey` keeps a password that is meant as a key in hexadecimal unquoted.
 */
function writeValue(value: string, isKey = false): string {
  return isHex(value) && !isKey ? `"${value}"` : escapeValue(value);
}

/** Whether a password that passed `checkPassword` is a key written in hexadecimal, not a passphrase. */
function isHexKey(security: Security, password: string): boolean {
  if (security === 'wpa') return password.length === 64;
  if (security === 'wep') return password.length === 10 || password.length === 26;
  return false;
}

/** The text of a QR code that joins `network`, or why it cannot be made yet. Nothing is trimmed. */
export function wifiQrText({ ssid, security, password, hidden }: WifiNetwork): WifiResult {
  const checks = [checkSsid(ssid), checkPassword(security, password)];
  // Something to fix comes before something to finish.
  const problem = checks.find((check) => check.status === 'invalid') ?? checks.find((check) => check.status !== 'ok');
  if (problem && problem.status !== 'ok') return { ok: false, ...problem };
  const write = (passwordText: string) =>
    [
      `T:${security === 'wpa' ? 'WPA' : security === 'wep' ? 'WEP' : 'nopass'}`,
      `S:${writeValue(ssid)}`,
      security === 'none' ? null : `P:${passwordText}`,
      hidden ? 'H:true' : null,
    ]
      .filter((part) => part !== null)
      .join(';');
  const text = `WIFI:${write(writeValue(password, isHexKey(security, password)))};;`;
  return { ok: true, text, masked: `WIFI:${write(PASSWORD_MASK)};;` };
}
