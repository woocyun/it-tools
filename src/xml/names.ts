// The Name production of XML 1.0, fifth edition, section 2.3.
const NAME_START_CHARS = String.raw`:A-Z_a-z\u{C0}-\u{D6}\u{D8}-\u{F6}\u{F8}-\u{2FF}\u{370}-\u{37D}\u{37F}-\u{1FFF}\u{200C}-\u{200D}\u{2070}-\u{218F}\u{2C00}-\u{2FEF}\u{3001}-\u{D7FF}\u{F900}-\u{FDCF}\u{FDF0}-\u{FFFD}\u{10000}-\u{EFFFF}`;
const NAME_CHARS = String.raw`${NAME_START_CHARS}\-.0-9\u{B7}\u{300}-\u{36F}\u{203F}-\u{2040}`;
const NAME_PATTERN = `[${NAME_START_CHARS}][${NAME_CHARS}]*`;

const NAME_AT = new RegExp(NAME_PATTERN, 'uy');
const WHOLE_NAME = new RegExp(`^${NAME_PATTERN}$`, 'u');

/** Characters XML 1.0 allows anywhere in a document (the Char production). */
export const ILLEGAL_CHARACTER = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/u;

/** The name that starts at `index`, or null if none does. */
export function nameAt(text: string, index: number): string | null {
  NAME_AT.lastIndex = index;
  const match = NAME_AT.exec(text);
  return match ? match[0] : null;
}

export function isName(text: string): boolean {
  return WHOLE_NAME.test(text);
}

/** Whether a code point may appear in an XML 1.0 document. */
export function isXmlCharacter(codePoint: number): boolean {
  return (
    codePoint === 0x09 ||
    codePoint === 0x0a ||
    codePoint === 0x0d ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff)
  );
}

/** The prefix of a qualified name, such as `soap` in `soap:Body`, or null if it has none. */
export function prefixOf(name: string): string | null {
  const colon = name.indexOf(':');
  return colon > 0 ? name.slice(0, colon) : null;
}
