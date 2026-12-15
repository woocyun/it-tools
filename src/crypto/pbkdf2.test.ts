import { bytesToHex, utf8Encode } from '@/encoding/utf8';

import { pbkdf2Sha256 } from './pbkdf2';

const hex = (bytes: Uint8Array) => bytesToHex(bytes, '');

describe('pbkdf2Sha256', () => {
  // RFC 7914 section 11 publishes these PBKDF2-HMAC-SHA-256 vectors.
  it('matches RFC 7914 for one iteration', async () => {
    const key = await pbkdf2Sha256(utf8Encode('passwd'), utf8Encode('salt'), 1, 64);
    expect(hex(key)).toBe(
      '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc' +
        '49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783',
    );
  });

  it('matches RFC 7914 for 80,000 iterations', async () => {
    const key = await pbkdf2Sha256(utf8Encode('Password'), utf8Encode('NaCl'), 80000, 64);
    expect(hex(key)).toBe(
      '4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56' +
        'a1d425a1225833549adb841b51c9b3176a272bdebba1d078478f62b397f33c8d',
    );
  });

  it('returns the length asked for', async () => {
    const key = await pbkdf2Sha256(utf8Encode('p'), utf8Encode('s'), 2, 48);
    expect(key.length).toBe(48);
  });

  it('refuses an iteration count below 1 or not whole', async () => {
    await expect(pbkdf2Sha256(utf8Encode('p'), utf8Encode('s'), 0, 32)).rejects.toThrow('iteration');
    await expect(pbkdf2Sha256(utf8Encode('p'), utf8Encode('s'), 1.5, 32)).rejects.toThrow('iteration');
  });
});
