import { registeredCodes, statusClass, unofficialCodes } from './codes';

/**
 * The assigned codes in the IANA HTTP Status Code Registry, as published in
 * http-status-codes-1.csv (registry last updated 2026-12-08): value, description, reference.
 */
const IANA: readonly [number, string, string][] = [
  [100, "Continue", "[RFC 9110, Section 15.2.1]"],
  [101, "Switching Protocols", "[RFC 9110, Section 15.2.2]"],
  [102, "Processing", "[RFC 2518]"],
  [103, "Early Hints", "[RFC 8297]"],
  [104, "Upload Resumption Supported (TEMPORARY - registered 2024-11-13, extension registered 2026-12-08, expires 2027-11-13)", "[draft-ietf-httpbis-resumable-upload-05]"],
  [200, "OK", "[RFC 9110, Section 15.3.1]"],
  [201, "Created", "[RFC 9110, Section 15.3.2]"],
  [202, "Accepted", "[RFC 9110, Section 15.3.3]"],
  [203, "Non-Authoritative Information", "[RFC 9110, Section 15.3.4]"],
  [204, "No Content", "[RFC 9110, Section 15.3.5]"],
  [205, "Reset Content", "[RFC 9110, Section 15.3.6]"],
  [206, "Partial Content", "[RFC 9110, Section 15.3.7]"],
  [207, "Multi-Status", "[RFC 4918]"],
  [208, "Already Reported", "[RFC 5842]"],
  [226, "IM Used", "[RFC 3229]"],
  [300, "Multiple Choices", "[RFC 9110, Section 15.4.1]"],
  [301, "Moved Permanently", "[RFC 9110, Section 15.4.2]"],
  [302, "Found", "[RFC 9110, Section 15.4.3]"],
  [303, "See Other", "[RFC 9110, Section 15.4.4]"],
  [304, "Not Modified", "[RFC 9110, Section 15.4.5]"],
  [305, "Use Proxy", "[RFC 9110, Section 15.4.6]"],
  [306, "(Unused)", "[RFC 9110, Section 15.4.7]"],
  [307, "Temporary Redirect", "[RFC 9110, Section 15.4.8]"],
  [308, "Permanent Redirect", "[RFC 9110, Section 15.4.9]"],
  [400, "Bad Request", "[RFC 9110, Section 15.5.1]"],
  [401, "Unauthorized", "[RFC 9110, Section 15.5.2]"],
  [402, "Payment Required", "[RFC 9110, Section 15.5.3]"],
  [403, "Forbidden", "[RFC 9110, Section 15.5.4]"],
  [404, "Not Found", "[RFC 9110, Section 15.5.5]"],
  [405, "Method Not Allowed", "[RFC 9110, Section 15.5.6]"],
  [406, "Not Acceptable", "[RFC 9110, Section 15.5.7]"],
  [407, "Proxy Authentication Required", "[RFC 9110, Section 15.5.8]"],
  [408, "Request Timeout", "[RFC 9110, Section 15.5.9]"],
  [409, "Conflict", "[RFC 9110, Section 15.5.10]"],
  [410, "Gone", "[RFC 9110, Section 15.5.11]"],
  [411, "Length Required", "[RFC 9110, Section 15.5.12]"],
  [412, "Precondition Failed", "[RFC 9110, Section 15.5.13]"],
  [413, "Content Too Large", "[RFC 9110, Section 15.5.14]"],
  [414, "URI Too Long", "[RFC 9110, Section 15.5.15]"],
  [415, "Unsupported Media Type", "[RFC 9110, Section 15.5.16]"],
  [416, "Range Not Satisfiable", "[RFC 9110, Section 15.5.17]"],
  [417, "Expectation Failed", "[RFC 9110, Section 15.5.18]"],
  [418, "(Unused)", "[RFC 9110, Section 15.5.19]"],
  [421, "Misdirected Request", "[RFC 9110, Section 15.5.20]"],
  [422, "Unprocessable Content", "[RFC 9110, Section 15.5.21]"],
  [423, "Locked", "[RFC 4918]"],
  [424, "Failed Dependency", "[RFC 4918]"],
  [425, "Too Early", "[RFC 8470]"],
  [426, "Upgrade Required", "[RFC 9110, Section 15.5.22]"],
  [428, "Precondition Required", "[RFC 6585]"],
  [429, "Too Many Requests", "[RFC 6585]"],
  [431, "Request Header Fields Too Large", "[RFC 6585]"],
  [451, "Unavailable For Legal Reasons", "[RFC 7725]"],
  [500, "Internal Server Error", "[RFC 9110, Section 15.6.1]"],
  [501, "Not Implemented", "[RFC 9110, Section 15.6.2]"],
  [502, "Bad Gateway", "[RFC 9110, Section 15.6.3]"],
  [503, "Service Unavailable", "[RFC 9110, Section 15.6.4]"],
  [504, "Gateway Timeout", "[RFC 9110, Section 15.6.5]"],
  [505, "HTTP Version Not Supported", "[RFC 9110, Section 15.6.6]"],
  [506, "Variant Also Negotiates", "[RFC 2295]"],
  [507, "Insufficient Storage", "[RFC 4918]"],
  [508, "Loop Detected", "[RFC 5842]"],
  [510, "Not Extended (OBSOLETED)", "[RFC 2774]; [Status change of HTTP experiments to Historic]"],
  [511, "Network Authentication Required", "[RFC 6585]"],
];

/** The reason phrase and state a registry description stands for. */
function fromRegistry(description: string) {
  if (description === '(Unused)') return { phrase: description, state: 'unused' };
  if (description.endsWith(' (OBSOLETED)')) return { phrase: description.replace(' (OBSOLETED)', ''), state: 'obsolete' };
  const temporary = /^(.*) \(TEMPORARY - .*\)$/.exec(description);
  if (temporary) return { phrase: temporary[1], state: 'temporary' };
  return { phrase: description, state: undefined };
}

/** "[RFC 9110, Section 15.5.5]; [other]" -> "RFC 9110, section 15.5.5" (the first reference). */
function firstReference(reference: string): string {
  return /^\[([^\]]+)\]/.exec(reference)![1].replace(', Section ', ', section ');
}

describe('registeredCodes', () => {
  it('lists every code in the registry exactly once, in order', () => {
    expect(registeredCodes.map((status) => status.code)).toEqual(IANA.map(([code]) => code));
  });

  it('uses the registry reason phrase, reference and state', () => {
    for (const [code, description, reference] of IANA) {
      const status = registeredCodes.find((candidate) => candidate.code === code)!;
      const expected = fromRegistry(description);
      expect([code, status.phrase]).toEqual([code, expected.phrase]);
      expect([code, status.spec]).toEqual([code, firstReference(reference)]);
      if (expected.state) expect([code, status.state]).toEqual([code, expected.state]);
      else expect([code, status.state]).toEqual([code, expect.stringMatching(/^(current|deprecated)$/)]);
    }
  });

  it('marks the codes their specifications deprecate', () => {
    const deprecated = registeredCodes.filter((status) => status.state === 'deprecated').map((status) => status.code);
    expect(deprecated).toEqual([102, 305]);
  });

  it('describes every code in one or two sentences', () => {
    for (const status of [...registeredCodes, ...unofficialCodes]) {
      const sentences = status.description.split(/(?<=[.!?])\s+(?=[A-Z])/);
      expect([status.code, sentences.length >= 1 && sentences.length <= 2]).toEqual([status.code, true]);
      expect(status.description.endsWith('.')).toBe(true);
    }
  });
});

describe('unofficialCodes', () => {
  it('only lists codes the registry has not assigned, each with an origin', () => {
    const assigned = new Set(IANA.map(([code]) => code));
    for (const status of unofficialCodes) {
      expect([status.code, assigned.has(status.code)]).toEqual([status.code, false]);
      expect(status.origin).toBeTruthy();
    }
    expect(new Set(unofficialCodes.map((status) => status.code)).size).toBe(unofficialCodes.length);
  });

  it('stays short', () => {
    expect(unofficialCodes.length).toBeLessThanOrEqual(12);
  });
});

describe('statusClass', () => {
  it('is the first digit', () => {
    expect([100, 226, 308, 451, 599].map(statusClass)).toEqual([1, 2, 3, 4, 5]);
  });
});
