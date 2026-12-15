import { qrPng } from '@/qr/png';
import { encodeQr } from '@/qr/qr';
import { scan } from '@/qr/testing';

import { checkPassword, checkSsid, escapeValue, PASSWORD_MASK, type WifiNetwork, wifiQrText } from './wifi';

const NETWORK: WifiNetwork = { ssid: 'Example Cafe', security: 'wpa', password: 'tea and biscuits', hidden: false };

function textFor(changes: Partial<WifiNetwork>): string {
  const result = wifiQrText({ ...NETWORK, ...changes });
  if (!result.ok) throw new Error(result.message);
  return result.text;
}

describe('wifiQrText', () => {
  it('writes the security, name and password', () => {
    expect(textFor({})).toBe('WIFI:T:WPA;S:Example Cafe;P:tea and biscuits;;');
    expect(textFor({ security: 'wep', password: 'pq!rs' })).toBe('WIFI:T:WEP;S:Example Cafe;P:pq!rs;;');
  });

  it('writes an open network as nopass, without the password', () => {
    expect(textFor({ security: 'none' })).toBe('WIFI:T:nopass;S:Example Cafe;;');
    expect(textFor({ security: 'none', password: '' })).toBe('WIFI:T:nopass;S:Example Cafe;;');
  });

  it('marks a hidden network', () => {
    expect(textFor({ hidden: true })).toBe('WIFI:T:WPA;S:Example Cafe;P:tea and biscuits;H:true;;');
    expect(textFor({ security: 'none', hidden: true })).toBe('WIFI:T:nopass;S:Example Cafe;H:true;;');
  });

  it('escapes backslashes, semicolons, commas, double quotes and colons', () => {
    expect(textFor({ ssid: 'a\\b;c,d"e:f', password: 'p\\;,":word' })).toBe(
      'WIFI:T:WPA;S:a\\\\b\\;c\\,d\\"e\\:f;P:p\\\\\\;\\,\\"\\:word;;',
    );
  });

  it('matches the example on the ZXing wiki', () => {
    expect(escapeValue('"foo;bar\\baz"')).toBe('\\"foo\\;bar\\\\baz\\"');
  });

  it('leaves other characters, spaces included, as they are', () => {
    expect(textFor({ ssid: ' Caf\u00e9 \u{1F375} ', password: ' with spaces ' })).toBe(
      'WIFI:T:WPA;S: Caf\u00e9 \u{1F375} ;P: with spaces ;;',
    );
  });

  it('quotes a name or password made only of hexadecimal digits, so it is read as text', () => {
    expect(textFor({ ssid: 'CAFE', password: '0123456789abcdef' })).toBe('WIFI:T:WPA;S:"CAFE";P:"0123456789abcdef";;');
    expect(textFor({ ssid: '42' })).toBe('WIFI:T:WPA;S:"42";P:tea and biscuits;;');
    expect(textFor({ security: 'wep', password: '12345' })).toBe('WIFI:T:WEP;S:Example Cafe;P:"12345";;');
    expect(textFor({ ssid: 'CAFE!' })).toBe('WIFI:T:WPA;S:CAFE!;P:tea and biscuits;;');
  });

  it('leaves a key given in hexadecimal unquoted', () => {
    const wpaKey = '0123456789abcdef'.repeat(4);
    expect(textFor({ password: wpaKey })).toBe(`WIFI:T:WPA;S:Example Cafe;P:${wpaKey};;`);
    expect(textFor({ security: 'wep', password: '0123456789' })).toBe('WIFI:T:WEP;S:Example Cafe;P:0123456789;;');
    expect(textFor({ security: 'wep', password: 'ABCDEF0123456789ABCDEF0123' })).toBe(
      'WIFI:T:WEP;S:Example Cafe;P:ABCDEF0123456789ABCDEF0123;;',
    );
  });

  it('gives the same text with the password masked, to show while it is hidden', () => {
    expect(wifiQrText({ ...NETWORK, ssid: 'pass;word', password: 'pass;word', hidden: true })).toEqual({
      ok: true,
      text: 'WIFI:T:WPA;S:pass\\;word;P:pass\\;word;H:true;;',
      masked: `WIFI:T:WPA;S:pass\\;word;P:${PASSWORD_MASK};H:true;;`,
    });
    expect(wifiQrText({ ...NETWORK, security: 'none' })).toMatchObject({ masked: 'WIFI:T:nopass;S:Example Cafe;;' });
  });

  it('reports what to fix before what to finish', () => {
    expect(wifiQrText({ ...NETWORK, ssid: '', password: 'caf\u00e9 au lait' })).toMatchObject({ ok: false, status: 'invalid' });
    expect(wifiQrText({ ...NETWORK, ssid: '', password: 'short' })).toEqual({
      ok: false,
      status: 'incomplete',
      message: 'Enter the name of the network.',
    });
  });

  const samples: Record<string, Partial<WifiNetwork>> = {
    plain: {},
    'every escaped character': { ssid: 'a\\b;c,d"e:f', password: 'p\\;,":word' },
    hexadecimal: { ssid: 'BEEF', password: '00112233' },
    'non-ASCII name': { ssid: 'Caf\u00e9 \u00fcber \u{1F375}' },
    open: { security: 'none', hidden: true },
  };

  for (const [name, changes] of Object.entries(samples)) {
    it(`makes a code that scans back to the same text: ${name}`, () => {
      const text = textFor(changes);
      const result = encodeQr(text, 'M');
      if (!result.ok) throw new Error('Too long');
      expect(scan(qrPng(result.code, 400))?.text).toBe(text);
    });
  }
});

describe('checkSsid', () => {
  it('asks for a name while there is none', () => {
    expect(checkSsid('')).toMatchObject({ status: 'incomplete' });
  });

  it('allows up to 32 bytes of UTF-8', () => {
    expect(checkSsid('a'.repeat(32))).toEqual({ status: 'ok' });
    expect(checkSsid('\u00e9'.repeat(16))).toEqual({ status: 'ok' });
    expect(checkSsid('a'.repeat(33))).toEqual({
      status: 'invalid',
      message: 'The name is 33 bytes long. A network name holds up to 32 bytes of UTF-8.',
    });
    expect(checkSsid('\u00e9'.repeat(17))).toMatchObject({ status: 'invalid' });
    expect(checkSsid('\u{1F375}'.repeat(9))).toMatchObject({ status: 'invalid' });
  });

  it('allows a single space', () => {
    expect(checkSsid(' ')).toEqual({ status: 'ok' });
  });
});

describe('checkPassword', () => {
  it('needs no password for an open network', () => {
    expect(checkPassword('none', '')).toEqual({ status: 'ok' });
  });

  it('asks for a password while there is none', () => {
    expect(checkPassword('wpa', '')).toEqual({ status: 'incomplete', message: 'Enter the password.' });
    expect(checkPassword('wep', '')).toEqual({ status: 'incomplete', message: 'Enter the password.' });
  });

  it('takes a WPA passphrase of 8 to 63 printable ASCII characters', () => {
    expect(checkPassword('wpa', 'a'.repeat(7))).toMatchObject({ status: 'incomplete' });
    expect(checkPassword('wpa', 'a'.repeat(8))).toEqual({ status: 'ok' });
    expect(checkPassword('wpa', ' ~!@#$%^&*()_+{}|:"<>?')).toEqual({ status: 'ok' });
    expect(checkPassword('wpa', 'a'.repeat(63))).toEqual({ status: 'ok' });
  });

  it('takes a WPA key of 64 hexadecimal digits, and nothing longer', () => {
    expect(checkPassword('wpa', 'aB3'.repeat(21) + 'f')).toEqual({ status: 'ok' });
    expect(checkPassword('wpa', 'g'.repeat(64))).toMatchObject({ status: 'invalid' });
    expect(checkPassword('wpa', 'a'.repeat(65))).toEqual({
      status: 'invalid',
      message: 'A WPA password has 8 to 63 characters, or is a key of 64 hexadecimal digits.',
    });
  });

  it('refuses characters outside printable ASCII', () => {
    for (const password of ['caf\u00e9 au lait', 'tab\there!', 'emoji \u{1F375}!', 'line\nbreak']) {
      expect(checkPassword('wpa', password)).toMatchObject({ status: 'invalid' });
      expect(checkPassword('wep', password)).toMatchObject({ status: 'invalid' });
    }
    // Even before the password is long enough.
    expect(checkPassword('wpa', '\u00e9')).toMatchObject({ status: 'invalid' });
  });

  it('takes WEP keys of 5 or 13 characters, or 10 or 26 hexadecimal digits', () => {
    expect(checkPassword('wep', 'a!b c')).toEqual({ status: 'ok' });
    expect(checkPassword('wep', 'thirteen-char')).toEqual({ status: 'ok' });
    expect(checkPassword('wep', '0123456789')).toEqual({ status: 'ok' });
    expect(checkPassword('wep', '0123456789abcdef0123456789')).toEqual({ status: 'ok' });
  });

  it('treats a WEP key that can still grow into a valid one as incomplete', () => {
    for (const password of ['abcd', 'abcdef', 'not hex!!!', 'abcdefghijklmn', '0123456789abcdef01234567']) {
      expect(checkPassword('wep', password)).toEqual({
        status: 'incomplete',
        message: 'A WEP key is 5 or 13 characters, or 10 or 26 hexadecimal digits.',
      });
    }
  });

  it('refuses a WEP key that cannot become valid', () => {
    expect(checkPassword('wep', 'g'.repeat(26))).toMatchObject({ status: 'invalid' });
    expect(checkPassword('wep', 'a'.repeat(27))).toMatchObject({ status: 'invalid' });
  });
});
