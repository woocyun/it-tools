import { registeredCodes, unofficialCodes } from './codes';
import { groupByClass, searchCodes } from './search';

function found(query: string, codes = registeredCodes): number[] {
  return searchCodes(codes, query).map((status) => status.code);
}

describe('searchCodes', () => {
  it('matches every code for an empty query', () => {
    expect(found('')).toHaveLength(registeredCodes.length);
    expect(found('   ')).toHaveLength(registeredCodes.length);
  });

  it('matches a whole code', () => {
    expect(found('404')).toEqual([404]);
    expect(found(' 418 ')).toEqual([418]);
  });

  it('matches codes starting with a partial number', () => {
    expect(found('40')).toEqual([400, 401, 402, 403, 404, 405, 406, 407, 408, 409]);
    expect(found('30')).toEqual([300, 301, 302, 303, 304, 305, 306, 307, 308]);
    expect(found('1')).toEqual([100, 101, 102, 103, 104]);
  });

  it('matches a class written with x', () => {
    expect(found('5xx')).toEqual(registeredCodes.filter((s) => s.code >= 500).map((s) => s.code));
    expect(found('2x')).toEqual(found('2'));
    expect(found('41X')).toEqual([410, 411, 412, 413, 414, 415, 416, 417, 418]);
  });

  it('finds nothing for numbers that are not codes', () => {
    expect(found('600')).toEqual([]);
    expect(found('4040')).toEqual([]);
    expect(found('420')).toEqual([]);
  });

  it('matches words in the phrase, ignoring case', () => {
    expect(found('method not allowed')).toEqual([405]);
    expect(found('not found')).toContain(404);
    expect(found('GATEWAY')).toEqual(expect.arrayContaining([502, 504]));
  });

  it('matches words in the description, aliases and specification', () => {
    expect(found('9110')).toHaveLength(registeredCodes.filter((s) => s.spec.startsWith('RFC 9110')).length);
    expect(found('teapot')).toEqual([418]);
    expect(found('payload')).toEqual([413]);
    expect(found('unprocessable entity')).toEqual([422]);
    expect(found('webdav locked')).toEqual([423]);
    expect(found('rfc 6585')).toEqual([428, 429, 431, 511]);
    expect(found('15.5.5')).toEqual([404]);
    expect(found('retry-after')).toEqual([429, 503]);
  });

  it('needs every word to match', () => {
    expect(found('4 timeout')).toEqual([408]);
    expect(found('5 timeout')).toEqual([504]);
    expect(found('redirect 2')).toEqual([]);
  });

  it('matches the class name', () => {
    expect(found('informational')).toEqual([100, 101, 102, 103, 104]);
  });

  it('searches unofficial codes by origin', () => {
    expect(found('cloudflare', unofficialCodes)).toEqual([520, 521, 522, 523, 524, 525, 526]);
    expect(found('nginx', unofficialCodes)).toEqual([444, 499]);
    expect(found('49', unofficialCodes)).toEqual([499]);
  });
});

describe('groupByClass', () => {
  it('splits codes into their classes, in order', () => {
    const groups = groupByClass(registeredCodes);
    expect(groups.map((group) => group.title)).toEqual([
      '1xx informational',
      '2xx success',
      '3xx redirection',
      '4xx client error',
      '5xx server error',
    ]);
    expect(groups.flatMap((group) => group.codes)).toEqual(registeredCodes);
  });

  it('leaves out classes with no codes', () => {
    const groups = groupByClass(searchCodes(registeredCodes, 'timeout'));
    expect(groups.map((group) => [group.statusClass, group.codes.map((s) => s.code)])).toEqual([
      [4, [408]],
      [5, [504]],
    ]);
  });
});
