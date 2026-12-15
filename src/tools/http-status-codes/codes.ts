/**
 * HTTP response status codes.
 *
 * The registered codes follow the IANA HTTP Status Code Registry
 * (https://www.iana.org/assignments/http-status-codes), last updated 2026-12-08: every
 * assigned code, its reason phrase as the registry spells it and the reference the
 * registry gives. The descriptions summarise RFC 9110 and the specifications the registry
 * points to. `codes.test.ts` holds a copy of the registry to check this table against.
 */

export type StatusClass = 1 | 2 | 3 | 4 | 5;

/**
 * - `current`: in use as specified.
 * - `deprecated`: still registered, but its specification says not to use it.
 * - `obsolete`: the registry marks it obsoleted.
 * - `unused`: reserved by the registry and not to be sent.
 * - `temporary`: a temporary registration for a specification still in draft.
 */
export type StatusState = 'current' | 'deprecated' | 'obsolete' | 'unused' | 'temporary';

export type StatusCode = {
  code: number;
  /** The reason phrase, as registered (or as its origin names it, for unofficial codes). */
  phrase: string;
  description: string;
  /** Older or informal names that should still find the code in search. */
  aliases: readonly string[];
  /** The defining specification, such as "RFC 9110, section 15.5.5". */
  spec: string;
  state: StatusState;
  /** For a code missing from the registry: who uses it. */
  origin?: string;
};

export const classNames: Record<StatusClass, string> = {
  1: 'Informational',
  2: 'Success',
  3: 'Redirection',
  4: 'Client error',
  5: 'Server error',
};

export function statusClass(code: number): StatusClass {
  return Math.floor(code / 100) as StatusClass;
}

type Entry = [code: number, phrase: string, spec: string, description: string, extra?: Partial<StatusCode>];

function build(entries: readonly Entry[]): StatusCode[] {
  return entries.map(([code, phrase, spec, description, extra]) => ({
    code,
    phrase,
    description,
    aliases: [],
    spec,
    state: 'current',
    ...extra,
  }));
}

/** Every code in the IANA registry, in order. */
export const registeredCodes: readonly StatusCode[] = build([
  [100, 'Continue', 'RFC 9110, section 15.2.1',
    'The server has received the request headers and the client may go on to send the body. Sent in reply to a request with "Expect: 100-continue".'],
  [101, 'Switching Protocols', 'RFC 9110, section 15.2.2',
    'The server agrees to switch to the protocol the client asked for in its Upgrade header, such as WebSocket.'],
  [102, 'Processing', 'RFC 2518',
    'A WebDAV interim response saying the server is still working on a long request. RFC 4918 dropped it, and clients should not rely on it.',
    { state: 'deprecated' }],
  [103, 'Early Hints', 'RFC 8297',
    'An interim response carrying headers, usually Link headers, so the client can start preloading resources while the server prepares the final response.'],
  [104, 'Upload Resumption Supported', 'draft-ietf-httpbis-resumable-upload-05',
    'An interim response telling the client that the server supports resumable uploads and where to resume an interrupted one. A temporary registration for a draft specification.',
    { state: 'temporary' }],

  [200, 'OK', 'RFC 9110, section 15.3.1',
    'The request succeeded. What the body holds depends on the method: the resource for GET, the result of the action for POST.'],
  [201, 'Created', 'RFC 9110, section 15.3.2',
    'The request succeeded and created one or more new resources, usually named in the Location header.'],
  [202, 'Accepted', 'RFC 9110, section 15.3.3',
    'The request has been accepted for processing, but the processing has not finished and may still fail.'],
  [203, 'Non-Authoritative Information', 'RFC 9110, section 15.3.4',
    'The request succeeded, but a transforming proxy changed the content the origin server sent.'],
  [204, 'No Content', 'RFC 9110, section 15.3.5',
    'The request succeeded and there is no body to send. A browser stays on the current page.'],
  [205, 'Reset Content', 'RFC 9110, section 15.3.6',
    'The request succeeded and the client should reset the view that sent it, such as clearing a form.'],
  [206, 'Partial Content', 'RFC 9110, section 15.3.7',
    'The server is sending only the byte ranges the client asked for in a Range header.'],
  [207, 'Multi-Status', 'RFC 4918',
    'A WebDAV response whose XML body holds a separate status for each of several resources.'],
  [208, 'Already Reported', 'RFC 5842',
    'Used inside a WebDAV multi-status body to say a resource was already listed earlier in the response, so it is not repeated.'],
  [226, 'IM Used', 'RFC 3229',
    'The server applied one or more instance manipulations, such as a delta encoding, to the current version of the resource.'],

  [300, 'Multiple Choices', 'RFC 9110, section 15.4.1',
    'The resource has several representations and the client or user should choose one. The server may suggest one in the Location header.'],
  [301, 'Moved Permanently', 'RFC 9110, section 15.4.2',
    'The resource has a new permanent URL, given in the Location header. Clients may change a POST to GET when following it.'],
  [302, 'Found', 'RFC 9110, section 15.4.3',
    'The resource is temporarily at another URL, given in the Location header. Clients may change a POST to GET when following it.',
    { aliases: ['Moved Temporarily'] }],
  [303, 'See Other', 'RFC 9110, section 15.4.4',
    'The client should fetch another URL with GET, often to show the result of a form submission.'],
  [304, 'Not Modified', 'RFC 9110, section 15.4.5',
    'A conditional GET or HEAD found that the resource has not changed, so the client can use its cached copy. There is no body.'],
  [305, 'Use Proxy', 'RFC 9110, section 15.4.6',
    'Asked the client to repeat the request through a proxy. Deprecated for security reasons; clients ignore it.',
    { state: 'deprecated' }],
  [306, '(Unused)', 'RFC 9110, section 15.4.7',
    'Was used in an early draft of HTTP/1.1 and is no longer used. The code is reserved.',
    { state: 'unused', aliases: ['Switch Proxy'] }],
  [307, 'Temporary Redirect', 'RFC 9110, section 15.4.8',
    'The resource is temporarily at another URL. Unlike 302, the client must repeat the same method and body there.'],
  [308, 'Permanent Redirect', 'RFC 9110, section 15.4.9',
    'The resource has a new permanent URL. Unlike 301, the client must repeat the same method and body there.'],

  [400, 'Bad Request', 'RFC 9110, section 15.5.1',
    'The server will not process the request because of a client error, such as malformed syntax or an invalid message.'],
  [401, 'Unauthorized', 'RFC 9110, section 15.5.2',
    'The request lacks valid credentials. The response includes a WWW-Authenticate header saying how to authenticate.'],
  [402, 'Payment Required', 'RFC 9110, section 15.5.3',
    'Reserved for future use. Some services send it when payment or a subscription is needed.'],
  [403, 'Forbidden', 'RFC 9110, section 15.5.4',
    'The server understood the request but refuses it. Unlike 401, sending credentials again will not help.'],
  [404, 'Not Found', 'RFC 9110, section 15.5.5',
    'The server has nothing at this URL, or will not say whether it does.'],
  [405, 'Method Not Allowed', 'RFC 9110, section 15.5.6',
    'The resource does not support the request method. The Allow header lists the methods it does support.'],
  [406, 'Not Acceptable', 'RFC 9110, section 15.5.7',
    'The server has no representation that matches the Accept headers of the request.'],
  [407, 'Proxy Authentication Required', 'RFC 9110, section 15.5.8',
    'Like 401, but the client must first authenticate with the proxy, as described in the Proxy-Authenticate header.'],
  [408, 'Request Timeout', 'RFC 9110, section 15.5.9',
    'The server did not receive a complete request in the time it was willing to wait, and is closing the connection.'],
  [409, 'Conflict', 'RFC 9110, section 15.5.10',
    'The request conflicts with the current state of the resource, such as an edit based on an old version.'],
  [410, 'Gone', 'RFC 9110, section 15.5.11',
    'The resource used to exist here and has been removed on purpose, with no forwarding address.'],
  [411, 'Length Required', 'RFC 9110, section 15.5.12',
    'The server refuses the request because it has no Content-Length header.'],
  [412, 'Precondition Failed', 'RFC 9110, section 15.5.13',
    'A condition in the request headers, such as If-Match or If-Unmodified-Since, was false.'],
  [413, 'Content Too Large', 'RFC 9110, section 15.5.14',
    'The request body is larger than the server is willing to process.',
    { aliases: ['Payload Too Large', 'Request Entity Too Large'] }],
  [414, 'URI Too Long', 'RFC 9110, section 15.5.15',
    'The URL of the request is longer than the server is willing to read.',
    { aliases: ['Request-URI Too Long'] }],
  [415, 'Unsupported Media Type', 'RFC 9110, section 15.5.16',
    'The server does not support the format or the content encoding of the request body.'],
  [416, 'Range Not Satisfiable', 'RFC 9110, section 15.5.17',
    'None of the byte ranges in the Range header overlap the resource, for example because they start past its end.',
    { aliases: ['Requested Range Not Satisfiable'] }],
  [417, 'Expectation Failed', 'RFC 9110, section 15.5.18',
    'The server cannot meet the expectation in the Expect header of the request.'],
  [418, '(Unused)', 'RFC 9110, section 15.5.19',
    'Reserved because the April Fools\' "I\'m a teapot" code from RFC 2324 is widely implemented as a joke. It cannot be assigned to anything else.',
    { state: 'unused', aliases: ["I'm a teapot"] }],
  [421, 'Misdirected Request', 'RFC 9110, section 15.5.20',
    'The request reached a server that cannot answer for this host, such as over a reused connection.'],
  [422, 'Unprocessable Content', 'RFC 9110, section 15.5.21',
    'The request is well formed, but the server cannot process the instructions it contains, such as data that fails validation.',
    { aliases: ['Unprocessable Entity'] }],
  [423, 'Locked', 'RFC 4918',
    'The WebDAV resource is locked.'],
  [424, 'Failed Dependency', 'RFC 4918',
    'The WebDAV method failed because another action it depended on failed.'],
  [425, 'Too Early', 'RFC 8470',
    'The server will not process a request sent in TLS early data, because it could be replayed.'],
  [426, 'Upgrade Required', 'RFC 9110, section 15.5.22',
    'The server refuses the request over the current protocol, but may accept it after an upgrade named in the Upgrade header.'],
  [428, 'Precondition Required', 'RFC 6585',
    'The server requires the request to be conditional, such as with If-Match, to prevent lost updates.'],
  [429, 'Too Many Requests', 'RFC 6585',
    'The client has sent too many requests in a given time. A Retry-After header may say how long to wait.'],
  [431, 'Request Header Fields Too Large', 'RFC 6585',
    'The server will not process the request because one header, or all the headers together, are too large.'],
  [451, 'Unavailable For Legal Reasons', 'RFC 7725',
    'The server is denying access to the resource because of a legal demand, such as a court order.'],

  [500, 'Internal Server Error', 'RFC 9110, section 15.6.1',
    'The server ran into an unexpected condition that kept it from completing the request.'],
  [501, 'Not Implemented', 'RFC 9110, section 15.6.2',
    'The server does not support the functionality needed, such as a request method it does not recognise.'],
  [502, 'Bad Gateway', 'RFC 9110, section 15.6.3',
    'A gateway or proxy received an invalid response from the server behind it.'],
  [503, 'Service Unavailable', 'RFC 9110, section 15.6.4',
    'The server cannot handle the request right now, because it is overloaded or down for maintenance. Retry-After may say when to try again.'],
  [504, 'Gateway Timeout', 'RFC 9110, section 15.6.5',
    'A gateway or proxy did not get a response in time from the server behind it.'],
  [505, 'HTTP Version Not Supported', 'RFC 9110, section 15.6.6',
    'The server does not support the major HTTP version used in the request.'],
  [506, 'Variant Also Negotiates', 'RFC 2295',
    'The server is misconfigured: the variant chosen by transparent content negotiation is itself set up to negotiate.'],
  [507, 'Insufficient Storage', 'RFC 4918',
    'The WebDAV server cannot store what it needs to complete the request.'],
  [508, 'Loop Detected', 'RFC 5842',
    'The WebDAV server stopped the operation because it found an infinite loop, such as bindings that point back to themselves.'],
  [510, 'Not Extended', 'RFC 2774',
    'The request did not meet the policy of the HTTP Extension Framework. That framework is now historic, and the registry marks the code obsoleted.',
    { state: 'obsolete' }],
  [511, 'Network Authentication Required', 'RFC 6585',
    'The client must log in to gain network access, as on a captive portal at a hotel or airport.'],
]);

/** Codes outside the registry that are often seen in logs and browsers. */
export const unofficialCodes: readonly StatusCode[] = build([
  [444, 'No Response', 'nginx',
    'nginx closes the connection without sending any response. It shows in nginx logs only; the client sees a dropped connection.',
    { origin: 'nginx' }],
  [499, 'Client Closed Request', 'nginx',
    'Logged by nginx when the client closed the connection before the server had sent its response.',
    { origin: 'nginx' }],
  [509, 'Bandwidth Limit Exceeded', 'Apache bandwidth modules, cPanel',
    'Sent by some web hosts when a site has used up its bandwidth allowance.',
    { origin: 'Web hosts' }],
  [520, 'Web Server Returned an Unknown Error', 'Cloudflare',
    'The origin server sent Cloudflare an empty, unknown or unexpected response.',
    { origin: 'Cloudflare' }],
  [521, 'Web Server Is Down', 'Cloudflare',
    'The origin server refused the connection from Cloudflare.',
    { origin: 'Cloudflare' }],
  [522, 'Connection Timed Out', 'Cloudflare',
    'Cloudflare could not complete a TCP connection to the origin server in time.',
    { origin: 'Cloudflare' }],
  [523, 'Origin Is Unreachable', 'Cloudflare',
    'Cloudflare could not reach the origin server, for example because of a DNS or routing problem.',
    { origin: 'Cloudflare' }],
  [524, 'A Timeout Occurred', 'Cloudflare',
    'Cloudflare connected to the origin server, but it did not send a response in time.',
    { origin: 'Cloudflare' }],
  [525, 'SSL Handshake Failed', 'Cloudflare',
    'The TLS handshake between Cloudflare and the origin server failed.',
    { origin: 'Cloudflare' }],
  [526, 'Invalid SSL Certificate', 'Cloudflare',
    'Cloudflare could not validate the TLS certificate of the origin server.',
    { origin: 'Cloudflare' }],
]);
