import {
  findRegion,
  flagEmoji,
  parsePhone,
  regionFromLocale,
  regions,
  searchRegions,
  type CountryCode,
  type PhoneDetails,
} from './phone';
import { regionNames } from './regions';

// Only numbers reserved for examples are used: Ofcom's drama ranges (UK), 555-01xx (North America), ACMA's fictitious
// ranges (Australia) and the example numbers that libphonenumber's metadata documents.

function parsed(input: string, country: CountryCode): PhoneDetails {
  const result = parsePhone(input, country);
  if (result.state !== 'parsed') throw new Error(`${input} was not parsed: ${JSON.stringify(result)}`);
  return result.details;
}

describe('parsePhone formats', () => {
  it('formats a UK fixed line number in every format', () => {
    expect(parsed('0118 496 0000', 'GB')).toEqual({
      possible: true,
      valid: true,
      region: 'GB',
      regionLabel: 'United Kingdom',
      callingCode: '+44',
      nationalNumber: '1184960000',
      type: 'Fixed line',
      extension: null,
      e164: '+441184960000',
      international: '+44 118 496 0000',
      national: '0118 496 0000',
      rfc3966: 'tel:+441184960000',
      internationalPrefix: null,
    });
  });

  it('formats a North American 555-01xx number', () => {
    const number = parsed('(201) 555-0123', 'US');
    expect(number).toMatchObject({
      valid: true,
      region: 'US',
      callingCode: '+1',
      nationalNumber: '2015550123',
      type: 'Fixed line or mobile',
      e164: '+12015550123',
      international: '+1 201 555 0123',
      national: '(201) 555-0123',
      rfc3966: 'tel:+12015550123',
    });
  });

  it('reads an Australian mobile number', () => {
    expect(parsed('0491 570 156', 'AU')).toMatchObject({
      valid: true,
      region: 'AU',
      type: 'Mobile',
      e164: '+61491570156',
      international: '+61 491 570 156',
      national: '0491 570 156',
    });
  });

  it('reads library example numbers of other countries', () => {
    expect(parsed('+33 6 12 34 56 78', 'US')).toMatchObject({ region: 'FR', type: 'Mobile', national: '06 12 34 56 78' });
    expect(parsed('030 123456', 'DE')).toMatchObject({ region: 'DE', type: 'Fixed line', e164: '+4930123456' });
    expect(parsed('090-1234-5678', 'JP')).toMatchObject({ region: 'JP', type: 'Mobile', e164: '+819012345678' });
  });

  it('ignores the default country when the number starts with a plus sign', () => {
    expect(parsed('+61 491 570 156', 'US')).toMatchObject({ region: 'AU', e164: '+61491570156' });
  });

  it('accepts dots, dashes and a trunk prefix in brackets', () => {
    expect(parsed('1.201.555.0123', 'US').e164).toBe('+12015550123');
    expect(parsed('201-555-0123', 'CA').e164).toBe('+12015550123');
    expect(parsed('+44 (0) 118 496 0000', 'US').e164).toBe('+441184960000');
  });
});

describe('parsePhone number types', () => {
  it('names toll-free numbers', () => {
    expect(parsed('0808 157 0000', 'GB').type).toBe('Toll-free');
    expect(parsed('1-800-555-0199', 'US').type).toBe('Toll-free');
  });

  it('names premium rate, VoIP and personal numbers from the metadata examples', () => {
    expect(parsed('0909 879 0000', 'GB').type).toBe('Premium rate');
    expect(parsed('056 1234 5678', 'GB').type).toBe('VoIP');
    expect(parsed('070 1234 5678', 'GB').type).toBe('Personal number');
  });

  it('reads non-geographic numbers', () => {
    expect(parsed('+800 1234 5678', 'GB')).toMatchObject({
      valid: true,
      region: null,
      regionLabel: 'Non-geographic',
      callingCode: '+800',
      type: 'Toll-free',
    });
  });

  it('marks numbers in unassigned ranges as possible but not valid', () => {
    expect(parsed('07700 900123', 'GB')).toMatchObject({
      possible: true,
      valid: false,
      region: 'GB',
      type: null,
      e164: '+447700900123',
    });
    expect(parsed('+44 1632 960123', 'US')).toMatchObject({
      valid: false,
      region: null,
      regionLabel: 'Not matched: United Kingdom, Guernsey, Isle of Man or Jersey',
    });
    expect(parsed('+1 999 555 0100', 'GB').regionLabel).toBe('Not matched: +1 is shared by 25 regions');
  });
});

describe('parsePhone extensions', () => {
  it.each([
    ['201-555-0123 x123', '123'],
    ['201-555-0123 ext. 123', '123'],
    ['201-555-0123 ext 123', '123'],
    ['201-555-0123#5', '5'],
  ])('reads %s', (input, extension) => {
    const number = parsed(input, 'US');
    expect(number.extension).toBe(extension);
    expect(number.e164).toBe('+12015550123');
    expect(number.international).toBe(`+1 201 555 0123 ext. ${extension}`);
    expect(number.rfc3966).toBe(`tel:+12015550123;ext=${extension}`);
  });
});

describe('parsePhone international prefixes', () => {
  it('reads 00 and 011 where the default country dials them', () => {
    expect(parsed('00 61 491 570 156', 'GB')).toMatchObject({ e164: '+61491570156', internationalPrefix: null });
    expect(parsed('011 61 491 570 156', 'US')).toMatchObject({ e164: '+61491570156', internationalPrefix: null });
  });

  it('reads the other prefix too', () => {
    expect(parsed('0061 491 570 156', 'US')).toMatchObject({ e164: '+61491570156', internationalPrefix: '00' });
    expect(parsed('011 61 491 570 156', 'GB')).toMatchObject({ e164: '+61491570156', internationalPrefix: '011' });
  });

  it('keeps UK numbers that start with 011 as national numbers', () => {
    expect(parsed('0118 496 0000', 'GB')).toMatchObject({ e164: '+441184960000', internationalPrefix: null });
  });
});

describe('parsePhone problems', () => {
  it('is empty for blank input', () => {
    expect(parsePhone('  ', 'GB')).toEqual({ state: 'empty' });
  });

  it('reads short input as unfinished', () => {
    expect(parsePhone('0', 'GB')).toEqual({
      state: 'incomplete',
      progress: 'Keep typing: too short so far.',
      error: 'Too short for a number in United Kingdom.',
    });
    expect(parsePhone('07', 'GB').state).toBe('incomplete');
    expect(parsePhone('+', 'GB').state).toBe('incomplete');
    expect(parsePhone('+4', 'GB').state).toBe('incomplete');
    expect(parsePhone('+1 555 0100', 'GB')).toMatchObject({ state: 'incomplete', error: 'Too short for a number in +1.' });
  });

  it('reads an extension mark without digits as unfinished', () => {
    expect(parsePhone('2015550123#', 'US')).toEqual({
      state: 'incomplete',
      progress: 'Type the digits of the extension.',
      error: 'The extension has no digits.',
    });
    expect(parsePhone('201-555-0123 ext.', 'US').state).toBe('incomplete');
    expect(parsePhone('(201) 555-0123 x', 'US').state).toBe('incomplete');
    expect(parsePhone('2015550123#12', 'US').state).toBe('parsed');
  });

  it('says when a number is too long', () => {
    expect(parsePhone('07700 900123 4567', 'GB')).toEqual({
      state: 'invalid',
      error: 'Too long for a number in United Kingdom.',
    });
  });

  it('says when a country calling code does not exist', () => {
    expect(parsePhone('+999 123 456', 'GB')).toEqual({ state: 'invalid', error: '+999 is not a country calling code.' });
  });

  it('says when the text is not a number', () => {
    expect(parsePhone('hello', 'GB')).toMatchObject({ state: 'invalid' });
    expect(parsePhone('+()', 'GB')).toMatchObject({ state: 'invalid' });
  });
});

describe('regions', () => {
  it('has a name for every region of the metadata', () => {
    for (const region of regions()) {
      expect(regionNames[region.code]).toBeDefined();
    }
    expect(regions().length).toBe(Object.keys(regionNames).length);
  });

  it('describes a region', () => {
    expect(findRegion('GB')).toEqual({ code: 'GB', name: 'United Kingdom', callingCode: '44', flag: flagEmoji('GB') });
    expect(flagEmoji('GB')).toBe(String.fromCodePoint(0x1f1ec, 0x1f1e7));
  });

  it('searches by name, code and calling code', () => {
    expect(searchRegions('kingdom').map((region) => region.code)).toEqual(['GB']);
    expect(searchRegions('cote').map((region) => region.code)).toEqual(['CI']);
    expect(searchRegions('au').map((region) => region.code)).toContain('AU');
    expect(searchRegions('+61').map((region) => region.code)).toEqual(['AU', 'CX', 'CC']);
    expect(searchRegions('').length).toBe(regions().length);
  });

  it('takes the default region from a locale', () => {
    expect(regionFromLocale('en-GB')).toBe('GB');
    expect(regionFromLocale('zh-Hant-TW')).toBe('TW');
    expect(regionFromLocale('fr_CA')).toBe('CA');
    expect(regionFromLocale('en')).toBe('US');
    expect(regionFromLocale('en-001')).toBe('US');
    expect(regionFromLocale(undefined)).toBe('US');
  });
});
