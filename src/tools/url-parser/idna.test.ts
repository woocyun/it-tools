import { domainToAscii, type DomainResult } from './idna';

function asciiOf(domain: string): string {
  const result = domainToAscii(domain);
  if (!result.ok) throw new Error(`Expected "${domain}" to convert, got: ${result.error}`);
  if (!result.certain) throw new Error(`Expected a certain result for "${domain}"`);
  return result.ascii;
}

function errorOf(domain: string): string {
  const result = domainToAscii(domain);
  if (result.ok) throw new Error(`Expected an error for "${domain}"`);
  return result.error;
}

describe('domainToAscii', () => {
  it('lowercases an ASCII domain and leaves the rest alone', () => {
    expect(domainToAscii('WWW.Example.COM')).toEqual({
      ok: true,
      ascii: 'www.example.com',
      certain: true,
      unicode: 'www.example.com',
    });
    expect(asciiOf('a..b.')).toBe('a..b.');
    expect(asciiOf('_x_.example')).toBe('_x_.example');
  });

  it('writes each non-ASCII label in Punycode', () => {
    expect(domainToAscii('bücher.example')).toEqual({
      ok: true,
      ascii: 'xn--bcher-kva.example',
      certain: true,
      unicode: 'bücher.example',
    });
    expect(asciiOf('日本.example')).toBe('xn--wgv71a.example');
    expect(asciiOf('\u{1f4a9}.example')).toBe('xn--ls8h.example');
  });

  it('maps case and compatibility forms as UTS #46 does', () => {
    expect(asciiOf('BÜCHER.example')).toBe('xn--bcher-kva.example');
    // Fullwidth letters and the ideographic full stop.
    expect(asciiOf('\uff45\uff58\uff41\uff4d\uff50\uff4c\uff45\u3002com')).toBe('example.com');
    expect(asciiOf('\u2167.example')).toBe('viii.example');
    expect(asciiOf('\ufb01.example')).toBe('fi.example');
    // A capital sigma becomes a plain sigma even at the end of a word.
    expect(asciiOf('ΑΣ.example')).toBe('xn--mxa0b.example');
    // The iota subscript becomes a full iota.
    expect(asciiOf('\u1fb3.example')).toBe('xn--mxaq.example');
    expect(asciiOf('\u0130.example')).toBe('xn--i-9bb.example');
  });

  it('keeps the sharp s and the final sigma, as nontransitional processing does', () => {
    expect(asciiOf('faß.example')).toBe('xn--fa-hia.example');
    expect(asciiOf('ς.example')).toBe('xn--3xa.example');
  });

  it('removes the code points UTS #46 ignores', () => {
    expect(asciiOf('ex\u00adam\u200bple.com')).toBe('example.com');
  });

  it('decodes xn-- labels for the Unicode form', () => {
    expect(domainToAscii('XN--BCHER-KVA.example')).toEqual({
      ok: true,
      ascii: 'xn--bcher-kva.example',
      certain: true,
      unicode: 'bücher.example',
    });
  });

  it('rejects xn-- labels that are not valid', () => {
    expect(errorOf('xn--zz.example')).toBe('The label "xn--zz" is not valid Punycode.');
    expect(errorOf('xn--.example')).toBe('The label "xn--" does not decode to any non-ASCII characters.');
    expect(errorOf('xn--abc-.example')).toBe('The label "xn--abc-" does not decode to any non-ASCII characters.');
    expect(errorOf('xn--ü.example')).toBe('The label "xn--ü" starts with xn-- but is not all ASCII.');
  });

  it('rejects labels that start with a combining mark', () => {
    expect(errorOf('\u0301a.example')).toBe('The label "\u0301a" starts with a combining mark.');
  });

  it('rejects code points that are not allowed', () => {
    expect(errorOf('a\ufffdb.example')).toBe('The host name holds bytes that are not UTF-8.');
    expect(errorOf('a\u2024b.example')).toBe('A host name cannot contain "\u2024".');
    expect(errorOf('a\u2488.example')).toBe('A host name cannot contain "\u2488".');
  });

  it('marks as uncertain what it cannot map with certainty, but still gives a Unicode form', () => {
    const uncertain = (domain: string): DomainResult => domainToAscii(domain);
    // The Bidi rule applies to right-to-left labels.
    expect(uncertain('مثال.example')).toMatchObject({ ok: true, certain: false, unicode: 'مثال.example' });
    // Joiners are allowed only next to certain letters.
    expect(uncertain('a\u200db.example')).toMatchObject({ ok: true, certain: false });
    // UTS #46 maps lowercase Cherokee to uppercase.
    expect(uncertain('ꭰ.example')).toMatchObject({ ok: true, certain: false });
    // Unassigned code points.
    expect(uncertain('a\u0378b.example')).toMatchObject({ ok: true, certain: false });
  });

  it('rejects an empty result', () => {
    expect(errorOf('\u00ad')).toBe('The host name is empty.');
  });

  // Node's URL implements UTS #46 with the full mapping table. Wherever this
  // mapping claims certainty, it must agree.
  it('agrees with Node for every code point in the Basic Multilingual Plane it is certain of', () => {
    // Added in Unicode 17, which Node's table does not have yet.
    const newer = new Set([
      0x0558, 0x058b, 0x058c, 0x0b53, 0x0b54, 0x1ade, 0x1adf, 0x1aec, 0x1aed, 0x1aee, 0x1aef, 0x1af0, 0x208f, 0x209d,
      0x209e, 0x209f, 0x20c2, 0x20c3, 0x20c4, 0x2e60, 0x2e61,
    ]);
    const forbidden = /[\u0000- #%/:<>?@[\\\]^|\u007f]/;
    const disagreements: string[] = [];
    let certain = 0;
    for (let code = 0xa0; code <= 0xffff; code++) {
      if ((code >= 0xd800 && code <= 0xdfff) || newer.has(code)) continue;
      const domain = `a${String.fromCharCode(code)}b.example`;
      const result = domainToAscii(domain);
      if (result.ok && !result.certain) continue;
      certain += 1;
      const mine = result.ok && !forbidden.test(result.ascii) ? result.ascii : null;
      let node: string | null = null;
      try {
        node = new URL(`http://${domain}/`).hostname;
      } catch {}
      if (mine !== node) disagreements.push(`U+${code.toString(16)}: ${mine} vs ${node}`);
    }
    expect(disagreements).toEqual([]);
    expect(certain).toBeGreaterThan(50000);
  });
});
