import { cleanLink, detectFormat, MAX_LAYERS, unwrapLink, type UnwrapResult } from './safelink';

const DATA =
  '05%7C02%7Cjane.doe%40example.org%7C1a2b3c4d5e6f47a8b9c0d1e2f3a4b5c6%7C00000000aaaa4bbbbcccc111122223333%7C0%7C0%7C638700000000000000%7CUnknown%7CTWFpbGZsb3d8eyJFbXB0eU1hcGkiOnRydWV9%7C0%7C%7C%7C';
const SAFE_LINK =
  'https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fwww.example.com%2Freport%3Fid%3D42%26lang%3Den%23summary' +
  `&data=${DATA}&sdata=Zm9vYmFyYmF6cXV4%2BAbC%2FdEf%3D&reserved=0`;

function unwrapped(result: UnwrapResult) {
  if (result.status !== 'unwrapped') throw new Error(`expected unwrapped, got ${JSON.stringify(result)}`);
  return result;
}

function malformedMessage(result: UnwrapResult): string {
  if (result.status !== 'malformed') throw new Error(`expected malformed, got ${JSON.stringify(result)}`);
  return result.message;
}

describe('cleanLink', () => {
  it('removes whitespace, line breaks and angle brackets', () => {
    expect(cleanLink('  <https://example.com/a\n  b>  ')).toBe('https://example.com/ab');
    expect(cleanLink('<<https://example.com/>>')).toBe('https://example.com/');
    expect(cleanLink('"https://example.com/"')).toBe('https://example.com/');
  });

  it('reads &amp; as &', () => {
    expect(cleanLink('https://example.com/?a=1&amp;b=2')).toBe('https://example.com/?a=1&b=2');
  });
});

describe('Microsoft Safe Links', () => {
  it('decodes the url and keeps the other parameters', () => {
    const result = unwrapped(unwrapLink(SAFE_LINK));
    expect(result.url).toBe('https://www.example.com/report?id=42&lang=en#summary');
    expect(result.steps).toHaveLength(1);
    const [step] = result.steps;
    expect(step.format).toBe('safe-links');
    expect(step.host).toBe('nam12.safelinks.protection.outlook.com');
    expect(step.params.map((param) => param.name)).toEqual(['data', 'sdata', 'reserved']);
    expect(step.params[0].value).toBe(
      '05|02|jane.doe@example.org|1a2b3c4d5e6f47a8b9c0d1e2f3a4b5c6|00000000aaaa4bbbbcccc111122223333|0|0|638700000000000000|Unknown|TWFpbGZsb3d8eyJFbXB0eU1hcGkiOnRydWV9|0|||',
    );
    expect(step.params[1].value).toBe('Zm9vYmFyYmF6cXV4+AbC/dEf=');
    expect(step.params[2].value).toBe('0');
    expect(step.addresses).toEqual(['jane.doe@example.org']);
    for (const param of step.params) expect(param.note).not.toBe('');
  });

  it('accepts the older format and other regional hosts', () => {
    const link =
      'https://eur01.safelinks.protection.outlook.com/?url=http%3A%2F%2Fexample.org%2F&data=02%7C01%7Csam%40example.com%7Cabc%7Cdef%7C0%7C0%7C636000000000000000&sdata=abc%3D&reserved=0';
    const result = unwrapped(unwrapLink(link));
    expect(result.url).toBe('http://example.org/');
    expect(result.steps[0].addresses).toEqual(['sam@example.com']);
  });

  it('accepts the US government cloud host, other paths and no scheme', () => {
    expect(unwrapped(unwrapLink('https://gcc02.safelinks.protection.office365.us/?url=https%3A%2F%2Fexample.com%2F')).url).toBe(
      'https://example.com/',
    );
    expect(unwrapped(unwrapLink('apc01.safelinks.protection.outlook.com/ap/w-12345/?url=https%3A%2F%2Fexample.com%2Fdoc')).url).toBe(
      'https://example.com/doc',
    );
    expect(unwrapped(unwrapLink('HTTPS://NAM04.SAFELINKS.PROTECTION.OUTLOOK.COM/?url=https%3A%2F%2Fexample.com%2F')).url).toBe(
      'https://example.com/',
    );
  });

  it('reads + as a space, as Microsoft writes the url as form data', () => {
    expect(unwrapped(unwrapLink('https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2F%3Fq%3Da%2Bb+c')).url).toBe(
      'https://example.com/?q=a+b c',
    );
  });

  it('accepts a link pasted from an email with brackets, a line break and &amp;', () => {
    const pasted = `  <${SAFE_LINK.slice(0, 60)}\n${SAFE_LINK.slice(60).replace(/&/g, '&amp;')}>\n`;
    expect(unwrapped(unwrapLink(pasted)).url).toBe('https://www.example.com/report?id=42&lang=en#summary');
  });

  it('says what is missing from a malformed Safe Link', () => {
    expect(malformedMessage(unwrapLink('https://nam12.safelinks.protection.outlook.com/?data=05%7C02'))).toMatch(/no url parameter/);
    expect(malformedMessage(unwrapLink('https://nam12.safelinks.protection.outlook.com/'))).toMatch(/no url parameter/);
    expect(malformedMessage(unwrapLink('https://nam12.safelinks.protection.outlook.com/?url=&data=1'))).toMatch(/empty/);
  });

  it('does not take look-alike hosts', () => {
    expect(unwrapLink('https://safelinks.protection.outlook.com.example.com/?url=https%3A%2F%2Fexample.org').status).toBe('unrecognized');
    expect(unwrapLink('https://nam12-safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.org').status).toBe('unrecognized');
  });
});

describe('Proofpoint URL Defense', () => {
  it('decodes v1', () => {
    const link = 'https://urldefense.proofpoint.com/v1/url?u=http%3A%2F%2Fwww.example.com%2Fa%2Bb%3Fx%3D1&k=abc%3D%0A&r=def&m=ghi&s=jkl';
    const result = unwrapped(unwrapLink(link));
    expect(result.url).toBe('http://www.example.com/a+b?x=1');
    expect(result.steps[0].format).toBe('proofpoint-v1');
    expect(result.steps[0].params.map((param) => param.name)).toEqual(['k', 'r', 'm', 's']);
  });

  it('decodes v2', () => {
    const link =
      'https://urldefense.proofpoint.com/v2/url?u=https-3A__www.example.com_some-5Fpath_page-3Fa-3D1-26b-3Dx-2Dy&d=DwMFaQ&c=AbCdEf&r=GhIj&m=KlMn&s=OpQr&e=';
    const result = unwrapped(unwrapLink(link));
    expect(result.url).toBe('https://www.example.com/some_path/page?a=1&b=x-y');
    expect(result.steps[0].format).toBe('proofpoint-v2');
    expect(result.steps[0].params.map((param) => param.name)).toEqual(['d', 'c', 'r', 'm', 's', 'e']);
  });

  it('decodes v3 with single replaced characters', () => {
    // "&" and "#" are taken out of the link and stored as Base64 "JiM".
    const link = 'https://urldefense.com/v3/__https://example.com/page?a=1*b=2*top__;JiM!!AbCdEf!GhIjKl$';
    const result = unwrapped(unwrapLink(link));
    expect(result.url).toBe('https://example.com/page?a=1&b=2#top');
    expect(result.steps[0].format).toBe('proofpoint-v3');
    expect(result.steps[0].params).toEqual([expect.objectContaining({ value: 'AbCdEf!GhIjKl' })]);
  });

  it('decodes v3 runs and non-ASCII characters', () => {
    // "**A" is a run of two: "~~"; then a single e with an acute accent.
    const replaced = Buffer.from('~~\u00e9', 'utf8').toString('base64url');
    const link = `https://urldefense.com/v3/__https://example.com/**Ab/caf*__;${replaced}!!x$`;
    expect(unwrapped(unwrapLink(link)).url).toBe('https://example.com/~~b/caf\u00e9');
  });

  it('decodes v3 with nothing replaced', () => {
    expect(unwrapped(unwrapLink('https://urldefense.com/v3/__https://example.org/__;!!Ab!Cd$')).url).toBe('https://example.org/');
  });

  it('says what is missing from malformed links', () => {
    expect(malformedMessage(unwrapLink('https://urldefense.proofpoint.com/v2/url?d=DwMFaQ&c=x'))).toMatch(/no u parameter/);
    expect(malformedMessage(unwrapLink('https://urldefense.proofpoint.com/v1/url?k=1'))).toMatch(/no u parameter/);
    expect(malformedMessage(unwrapLink('https://urldefense.com/v3/__https://example.com/pa'))).toMatch(/no __;/);
    expect(malformedMessage(unwrapLink('https://urldefense.com/v3/https://example.com/'))).toMatch(/does not have __/);
    expect(malformedMessage(unwrapLink('https://urldefense.com/v3/__https://example.com/a*b*c__;Jg!!x$'))).toMatch(/more \* markers/);
    expect(malformedMessage(unwrapLink('https://urldefense.com/v3/__https://example.com/a*b__;%%%!!x$'))).toMatch(/not valid Base64/);
  });
});

describe('Google redirects', () => {
  it('decodes q and keeps the other parameters', () => {
    const link = 'https://www.google.com/url?q=https://example.com/a%3Fb%3D1%26c%3D2&sa=D&source=editors&ust=1700000000000000&usg=AOvVaw0abc';
    const result = unwrapped(unwrapLink(link));
    expect(result.url).toBe('https://example.com/a?b=1&c=2');
    expect(result.steps[0].params.map((param) => param.name)).toEqual(['sa', 'source', 'ust', 'usg']);
  });

  it('decodes url= and country domains', () => {
    expect(unwrapped(unwrapLink('https://www.google.co.uk/url?sa=t&url=https%3A%2F%2Fexample.org%2F')).url).toBe('https://example.org/');
  });

  it('says what is missing', () => {
    expect(malformedMessage(unwrapLink('https://www.google.com/url?sa=D'))).toMatch(/no q or url parameter/);
  });

  it('leaves other Google pages alone', () => {
    expect(unwrapLink('https://www.google.com/search?q=example').status).toBe('unrecognized');
  });
});

describe('nesting', () => {
  it('unwraps each layer in turn', () => {
    const google = `https://www.google.com/url?q=${encodeURIComponent('https://example.com/final?x=1')}&sa=D`;
    const proofpoint = `https://urldefense.proofpoint.com/v2/url?u=${encodeURIComponent(google).replace(/%/g, '-').replace(/\//g, '_')}&d=DwMFaQ`;
    const safe = `https://nam12.safelinks.protection.outlook.com/?url=${encodeURIComponent(proofpoint)}&data=05%7C02%7Cpat%40example.org&reserved=0`;
    const result = unwrapped(unwrapLink(safe));
    expect(result.steps.map((step) => step.format)).toEqual(['safe-links', 'proofpoint-v2', 'google']);
    expect(result.steps[0].output).toBe(proofpoint);
    expect(result.steps[1].input).toBe(proofpoint);
    expect(result.steps[1].output).toBe(google);
    expect(result.url).toBe('https://example.com/final?x=1');
  });

  it('keeps the layers unwrapped before a malformed one', () => {
    const safe = `https://nam12.safelinks.protection.outlook.com/?url=${encodeURIComponent('https://urldefense.proofpoint.com/v2/url?d=x')}`;
    const result = unwrapLink(safe);
    expect(result.status).toBe('malformed');
    if (result.status === 'malformed') {
      expect(result.steps).toHaveLength(1);
      expect(result.format).toBe('proofpoint-v2');
    }
  });

  it(`stops after ${MAX_LAYERS} layers`, () => {
    let link = 'https://example.com/';
    for (let layer = 0; layer <= MAX_LAYERS; layer++) {
      link = `https://nam12.safelinks.protection.outlook.com/?url=${encodeURIComponent(link)}`;
    }
    expect(malformedMessage(unwrapLink(link))).toMatch(/more than 10 times/);
  });
});

describe('other input', () => {
  it('is empty for blank text', () => {
    expect(unwrapLink('  \n ').status).toBe('empty');
    expect(unwrapLink('<>').status).toBe('empty');
  });

  it('does not recognize plain links or text', () => {
    expect(unwrapLink('https://example.com/?url=https://example.org').status).toBe('unrecognized');
    expect(unwrapLink('hello there').status).toBe('unrecognized');
    expect(unwrapLink('mailto:someone@example.com').status).toBe('unrecognized');
  });

  it('detects formats without unwrapping', () => {
    expect(detectFormat(SAFE_LINK)?.format).toBe('safe-links');
    expect(detectFormat('https://urldefense.com/v3/__x__;!!')?.format).toBe('proofpoint-v3');
    expect(detectFormat('https://urldefense.com/v4/__x')).toBeNull();
  });
});
