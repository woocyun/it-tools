import { ILLEGAL_CHARACTER, isXmlCharacter, nameAt, prefixOf } from './names';
import type {
  XmlAttribute,
  XmlContent,
  XmlDocument,
  XmlElement,
  XmlProblem,
  XmlTopLevelNode,
} from './types';

export type XmlParseResult =
  /** `document` is null when there is nothing but whitespace. */
  | { ok: true; document: XmlDocument | null; warnings: XmlProblem[] }
  | { ok: false; error: XmlProblem; warnings: XmlProblem[] };

/** Elements nested deeper than this are refused, so that code walking the tree can recurse. */
export const MAX_DEPTH = 500;
/** References to entities declared in the DOCTYPE expanded in one document, nested ones included. */
export const MAX_ENTITY_EXPANSIONS = 10_000;
/** Characters those references expand to in one document. */
export const MAX_EXPANDED_LENGTH = 1_000_000;
/** Warnings kept for one document. */
const MAX_WARNINGS = 20;

const BYTE_ORDER_MARK = 0xfeff;
const WHITESPACE = /^[ \t\r\n]*$/;
const XML_DECLARATION =
  /^[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(["'])1\.[0-9]+\1(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(["'])[A-Za-z][A-Za-z0-9._-]*\2)?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(["'])(?:yes|no)\3)?[ \t\r\n]*$/;

const PREDEFINED: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', apos: "'", quot: '"' };

type Entity =
  | { kind: 'internal'; value: string }
  | { kind: 'external' }
  | { kind: 'unparsed' }
  /** Its value uses a parameter entity, which is not read. */
  | { kind: 'unresolved' };

type Context = 'text' | 'attribute';

class SyntaxProblem extends Error {
  readonly index: number;

  constructor(message: string, index: number) {
    super(message);
    this.index = index;
  }
}

/**
 * Reads XML 1.0 and checks that it is well-formed. It reads no DTD: the DOCTYPE is kept as written, and entities
 * declared in its internal subset are expanded only to report the decoded text, up to a limit. External entities and
 * DTDs are never fetched. Namespace prefixes that are not declared are reported as warnings.
 *
 * Open elements are kept on a list instead of the call stack.
 */
export function parseXml(input: string): XmlParseResult {
  const text = input.charCodeAt(0) === BYTE_ORDER_MARK ? input.slice(1) : input;
  const parser = new Parser(text);
  try {
    const document = parser.parse();
    return { ok: true, document, warnings: parser.warnings() };
  } catch (error) {
    if (!(error instanceof SyntaxProblem)) throw error;
    return { ok: false, error: { message: error.message, ...lineAndColumn(text, error.index) }, warnings: parser.warnings() };
  }
}

type Open = { element: XmlElement; index: number; namespaces: ReadonlyMap<string, string> };

const ROOT_NAMESPACES: ReadonlyMap<string, string> = new Map([
  ['xml', 'http://www.w3.org/XML/1998/namespace'],
  ['xmlns', 'http://www.w3.org/2000/xmlns/'],
]);

class Parser {
  private readonly text: string;
  private index = 0;
  private readonly nodes: XmlTopLevelNode[] = [];
  private root: XmlElement | null = null;
  private readonly open: Open[] = [];
  private readonly entities = new Map<string, Entity>();
  /** The DOCTYPE names an external DTD or uses parameter entities, so entities may be declared where they are not read. */
  private dtdIncomplete = false;
  private sawDoctype = false;
  private expansions = 0;
  private expandedLength = 0;
  private readonly warningList: { message: string; index: number }[] = [];
  private readonly warned = new Set<string>();

  constructor(text: string) {
    this.text = text;
  }

  warnings(): XmlProblem[] {
    return this.warningList.map(({ message, index }) => ({ message, ...lineAndColumn(this.text, index) }));
  }

  parse(): XmlDocument | null {
    const { text } = this;
    const illegal = ILLEGAL_CHARACTER.exec(text);
    if (illegal) {
      const code = illegal[0].codePointAt(0) ?? 0;
      throw new SyntaxProblem(`The character ${unicodeName(code)} is not allowed in XML.`, illegal.index);
    }
    if (/^<\?xml[ \t\r\n?]/.test(text)) this.readDeclaration();

    while (this.index < text.length) {
      if (text.charCodeAt(this.index) !== 0x3c /* < */) {
        this.readText();
      } else if (text.startsWith('</', this.index)) {
        this.readEndTag();
      } else if (text.startsWith('<!--', this.index)) {
        this.readComment();
      } else if (text.startsWith('<![CDATA[', this.index)) {
        this.readCData();
      } else if (text.startsWith('<!DOCTYPE', this.index)) {
        this.readDoctype();
      } else if (text.startsWith('<?', this.index)) {
        this.readProcessingInstruction();
      } else if (text.startsWith('<!', this.index)) {
        throw new SyntaxProblem('Expected a comment, CDATA section or DOCTYPE after "<!".', this.index);
      } else {
        this.readStartTag();
      }
    }

    const unclosed = this.open[this.open.length - 1];
    if (unclosed) throw new SyntaxProblem(`<${unclosed.element.name}> is not closed.`, unclosed.index);
    if (!this.root) {
      if (this.nodes.length === 0) return null;
      throw new SyntaxProblem('There is no root element.', text.length);
    }
    return { nodes: this.nodes, root: this.root };
  }

  private warn(message: string, index: number): void {
    if (this.warned.has(message) || this.warningList.length >= MAX_WARNINGS) return;
    this.warned.add(message);
    this.warningList.push({ message, index });
  }

  private append(node: XmlContent): void {
    const parent = this.open[this.open.length - 1];
    if (parent) {
      parent.element.children.push(node);
    } else if (node.type === 'element' || node.type === 'comment' || node.type === 'pi') {
      this.nodes.push(node);
    }
  }

  private skipWhitespace(): boolean {
    const start = this.index;
    while (this.index < this.text.length && isWhitespace(this.text.charCodeAt(this.index))) this.index++;
    return this.index > start;
  }

  private expect(literal: string, message: string): void {
    if (!this.text.startsWith(literal, this.index)) throw new SyntaxProblem(message, this.index);
    this.index += literal.length;
  }

  private readDeclaration(): void {
    const start = this.index;
    const end = this.text.indexOf('?>', start);
    if (end === -1) throw new SyntaxProblem('The XML declaration is not closed with "?>".', start);
    const inner = this.text.slice(start + 5, end);
    if (!XML_DECLARATION.test(inner)) {
      throw new SyntaxProblem(
        'The XML declaration needs version="1.0", then optionally encoding and standalone="yes" or "no", in that order.',
        start,
      );
    }
    this.nodes.push({ type: 'declaration', text: inner });
    this.index = end + 2;
  }

  private readText(): void {
    const { text } = this;
    const start = this.index;
    const next = text.indexOf('<', start);
    const end = next === -1 ? text.length : next;
    const raw = text.slice(start, end);
    this.index = end;

    if (this.open.length === 0) {
      if (WHITESPACE.test(raw)) return;
      const offset = raw.search(/[^ \t\r\n]/);
      throw new SyntaxProblem(
        this.root ? 'Text is not allowed after the root element.' : 'Text is not allowed before the root element.',
        start + offset,
      );
    }
    const cdataEnd = raw.indexOf(']]>');
    if (cdataEnd !== -1) throw new SyntaxProblem('"]]>" is not allowed in text. Write it as "]]&gt;".', start + cdataEnd);
    this.append({ type: 'text', raw, value: this.decode(raw, start, 'text', [], start) });
  }

  private readComment(): void {
    const start = this.index;
    const end = this.text.indexOf('-->', start + 4);
    if (end === -1) throw new SyntaxProblem('This comment is not closed with "-->".', start);
    const value = this.text.slice(start + 4, end);
    const dashes = value.indexOf('--');
    if (dashes !== -1) throw new SyntaxProblem('Comments cannot contain "--".', start + 4 + dashes);
    if (value.endsWith('-')) throw new SyntaxProblem('Comments cannot end with "--->".', end - 1);
    this.append({ type: 'comment', value });
    this.index = end + 3;
  }

  private readCData(): void {
    const start = this.index;
    if (this.open.length === 0) throw new SyntaxProblem('CDATA sections are only allowed inside the root element.', start);
    const end = this.text.indexOf(']]>', start + 9);
    if (end === -1) throw new SyntaxProblem('This CDATA section is not closed with "]]>".', start);
    this.append({ type: 'cdata', value: this.text.slice(start + 9, end) });
    this.index = end + 3;
  }

  private readProcessingInstruction(): void {
    const start = this.index;
    this.index += 2;
    const target = nameAt(this.text, this.index);
    if (!target) throw new SyntaxProblem('Expected a processing instruction target after "<?".', this.index);
    if (target.toLowerCase() === 'xml') {
      throw new SyntaxProblem('The XML declaration is only allowed at the very start of the document.', start);
    }
    this.index += target.length;
    const end = this.text.indexOf('?>', this.index);
    if (end === -1) throw new SyntaxProblem('This processing instruction is not closed with "?>".', start);
    if (end > this.index && !isWhitespace(this.text.charCodeAt(this.index))) {
      throw new SyntaxProblem(`Expected whitespace or "?>" after "<?${target}".`, this.index);
    }
    this.append({ type: 'pi', target, data: this.text.slice(this.index, end) });
    this.index = end + 2;
  }

  private readStartTag(): void {
    const { text } = this;
    const start = this.index;
    this.index++;
    const name = nameAt(text, this.index);
    if (!name) throw new SyntaxProblem('Expected an element name after "<". Write a "<" in text as "&lt;".', this.index);
    this.index += name.length;

    const attributes: XmlAttribute[] = [];
    const attributeIndexes: number[] = [];
    let selfClosing: boolean;
    for (;;) {
      const spaced = this.skipWhitespace();
      if (text.startsWith('>', this.index)) {
        this.index++;
        selfClosing = false;
        break;
      }
      if (text.startsWith('/>', this.index)) {
        this.index += 2;
        selfClosing = true;
        break;
      }
      if (this.index >= text.length) throw new SyntaxProblem(`<${name}> is not closed with ">".`, start);
      const attributeStart = this.index;
      const attributeName = nameAt(text, this.index);
      if (!attributeName) throw new SyntaxProblem(`Expected an attribute name, ">" or "/>" in <${name}>.`, this.index);
      if (!spaced) throw new SyntaxProblem('Expected whitespace before this attribute.', this.index);
      this.index += attributeName.length;
      this.skipWhitespace();
      this.expect('=', `Expected "=" after the attribute ${attributeName}.`);
      this.skipWhitespace();
      const quote = text[this.index];
      if (quote !== '"' && quote !== "'") {
        throw new SyntaxProblem(`The value of the attribute ${attributeName} must be in quotes.`, this.index);
      }
      const valueStart = this.index + 1;
      const valueEnd = text.indexOf(quote, valueStart);
      if (valueEnd === -1) throw new SyntaxProblem(`The value of the attribute ${attributeName} is not closed.`, this.index);
      const raw = text.slice(valueStart, valueEnd);
      const lessThan = raw.indexOf('<');
      if (lessThan !== -1) {
        throw new SyntaxProblem('"<" is not allowed in an attribute value. Write it as "&lt;".', valueStart + lessThan);
      }
      if (attributes.some((attribute) => attribute.name === attributeName)) {
        throw new SyntaxProblem(`The attribute ${attributeName} appears twice in <${name}>.`, attributeStart);
      }
      const value = this.decode(raw, valueStart, 'attribute', [], valueStart);
      attributes.push({ name: attributeName, raw, value, quote });
      attributeIndexes.push(attributeStart);
      this.index = valueEnd + 1;
    }

    const parent = this.open[this.open.length - 1];
    if (!parent && this.root) {
      throw new SyntaxProblem(`Only one root element is allowed, and <${this.root.name}> came first.`, start);
    }
    if (this.open.length >= MAX_DEPTH) {
      throw new SyntaxProblem(`Elements are nested more than ${MAX_DEPTH} levels deep.`, start);
    }

    const namespaces = this.checkNamespaces(name, start, attributes, attributeIndexes, parent?.namespaces ?? ROOT_NAMESPACES);
    const element: XmlElement = { type: 'element', name, attributes, children: [], selfClosing };
    this.append(element);
    if (!parent) this.root = element;
    if (!selfClosing) this.open.push({ element, index: start, namespaces });
  }

  private checkNamespaces(
    name: string,
    index: number,
    attributes: XmlAttribute[],
    attributeIndexes: number[],
    inherited: ReadonlyMap<string, string>,
  ): ReadonlyMap<string, string> {
    let namespaces = inherited;
    for (const attribute of attributes) {
      if (attribute.name.startsWith('xmlns:')) {
        if (namespaces === inherited) namespaces = new Map(inherited);
        (namespaces as Map<string, string>).set(attribute.name.slice(6), attribute.value);
      }
    }
    const check = (qualified: string, at: number) => {
      const prefix = prefixOf(qualified);
      if (prefix !== null && !namespaces.has(prefix)) {
        this.warn(`The namespace prefix "${prefix}" is not declared.`, at);
      }
    };
    check(name, index + 1);
    attributes.forEach((attribute, n) => {
      if (attribute.name !== 'xmlns' && !attribute.name.startsWith('xmlns:')) check(attribute.name, attributeIndexes[n]);
    });
    return namespaces;
  }

  private readEndTag(): void {
    const start = this.index;
    this.index += 2;
    const name = nameAt(this.text, this.index);
    if (!name) throw new SyntaxProblem('Expected an element name after "</".', this.index);
    this.index += name.length;
    this.skipWhitespace();
    this.expect('>', `Expected ">" to end </${name}>.`);

    const top = this.open.pop();
    if (!top) throw new SyntaxProblem(`</${name}> has no matching start tag.`, start);
    if (top.element.name !== name) {
      const opened = lineAndColumn(this.text, top.index);
      throw new SyntaxProblem(
        `Expected </${top.element.name}> to close <${top.element.name}> from line ${opened.line}, but found </${name}>.`,
        start,
      );
    }
  }

  private readDoctype(): void {
    const { text } = this;
    const start = this.index;
    if (this.sawDoctype) throw new SyntaxProblem('Only one DOCTYPE is allowed.', start);
    if (this.root) throw new SyntaxProblem('The DOCTYPE must come before the root element.', start);
    this.sawDoctype = true;
    this.index += 9;
    if (!this.skipWhitespace()) throw new SyntaxProblem('Expected whitespace after "<!DOCTYPE".', this.index);
    const name = nameAt(text, this.index);
    if (!name) throw new SyntaxProblem('Expected the root element name after "<!DOCTYPE".', this.index);
    this.index += name.length;
    const spaced = this.skipWhitespace();
    if (spaced && (text.startsWith('SYSTEM', this.index) || text.startsWith('PUBLIC', this.index))) {
      this.readExternalId();
      this.dtdIncomplete = true;
      this.skipWhitespace();
    }
    if (text.startsWith('[', this.index)) {
      this.index++;
      this.readInternalSubset(start);
      this.skipWhitespace();
    }
    this.expect('>', 'Expected ">" to end the DOCTYPE.');
    this.nodes.push({ type: 'doctype', name, raw: text.slice(start, this.index) });
  }

  /** Reads `SYSTEM "uri"` or `PUBLIC "id" "uri"`. Nothing is fetched. */
  private readExternalId(): void {
    const isPublic = this.text.startsWith('PUBLIC', this.index);
    this.index += 6;
    if (!this.skipWhitespace()) throw new SyntaxProblem(`Expected whitespace after ${isPublic ? 'PUBLIC' : 'SYSTEM'}.`, this.index);
    this.readQuoted();
    if (isPublic) {
      if (!this.skipWhitespace()) throw new SyntaxProblem('Expected whitespace and a system identifier.', this.index);
      this.readQuoted();
    }
  }

  private readQuoted(): string {
    const quote = this.text[this.index];
    if (quote !== '"' && quote !== "'") throw new SyntaxProblem('Expected a quoted value.', this.index);
    const end = this.text.indexOf(quote, this.index + 1);
    if (end === -1) throw new SyntaxProblem('This quoted value is not closed.', this.index);
    const value = this.text.slice(this.index + 1, end);
    this.index = end + 1;
    return value;
  }

  private readInternalSubset(doctypeStart: number): void {
    const { text } = this;
    for (;;) {
      this.skipWhitespace();
      if (this.index >= text.length) throw new SyntaxProblem('The DOCTYPE\'s internal subset is not closed with "]".', doctypeStart);
      if (text.startsWith(']', this.index)) {
        this.index++;
        return;
      }
      if (text.startsWith('<!--', this.index)) {
        const end = text.indexOf('-->', this.index + 4);
        if (end === -1) throw new SyntaxProblem('This comment is not closed with "-->".', this.index);
        this.index = end + 3;
      } else if (text.startsWith('<?', this.index)) {
        const end = text.indexOf('?>', this.index + 2);
        if (end === -1) throw new SyntaxProblem('This processing instruction is not closed with "?>".', this.index);
        this.index = end + 2;
      } else if (text.startsWith('%', this.index)) {
        const name = nameAt(text, this.index + 1);
        if (!name || text[this.index + 1 + name.length] !== ';') {
          throw new SyntaxProblem('Expected a parameter entity reference such as "%name;".', this.index);
        }
        this.dtdIncomplete = true;
        this.index += name.length + 2;
      } else if (text.startsWith('<!ENTITY', this.index)) {
        this.readEntityDeclaration();
      } else if (/^<!(?:ELEMENT|ATTLIST|NOTATION)[ \t\r\n]/.test(text.slice(this.index, this.index + 11))) {
        this.skipDeclaration();
      } else {
        throw new SyntaxProblem('Expected a markup declaration or "]" in the DOCTYPE.', this.index);
      }
    }
  }

  /** Skips an element, attribute list or notation declaration, which this parser does not use. */
  private skipDeclaration(): void {
    const { text } = this;
    const start = this.index;
    let quote: string | null = null;
    for (let i = start + 2; i < text.length; i++) {
      const char = text[i];
      if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '>') {
        this.index = i + 1;
        return;
      }
    }
    throw new SyntaxProblem('This declaration is not closed with ">".', start);
  }

  private readEntityDeclaration(): void {
    const { text } = this;
    this.index += 8;
    if (!this.skipWhitespace()) throw new SyntaxProblem('Expected whitespace after "<!ENTITY".', this.index);
    let parameter = false;
    if (text.startsWith('%', this.index)) {
      parameter = true;
      this.index++;
      if (!this.skipWhitespace()) throw new SyntaxProblem('Expected whitespace after "%".', this.index);
    }
    const name = nameAt(text, this.index);
    if (!name) throw new SyntaxProblem('Expected an entity name.', this.index);
    this.index += name.length;
    if (!this.skipWhitespace()) throw new SyntaxProblem(`Expected whitespace after the entity name ${name}.`, this.index);

    let entity: Entity;
    if (text.startsWith('SYSTEM', this.index) || text.startsWith('PUBLIC', this.index)) {
      this.readExternalId();
      entity = { kind: 'external' };
      const spaced = this.skipWhitespace();
      if (spaced && text.startsWith('NDATA', this.index)) {
        this.index += 5;
        if (!this.skipWhitespace()) throw new SyntaxProblem('Expected whitespace after NDATA.', this.index);
        const notation = nameAt(text, this.index);
        if (!notation) throw new SyntaxProblem('Expected a notation name after NDATA.', this.index);
        this.index += notation.length;
        entity = { kind: 'unparsed' };
      }
    } else {
      const valueStart = this.index + 1;
      const literal = this.readQuoted();
      entity = /%/.test(literal)
        ? { kind: 'unresolved' }
        : { kind: 'internal', value: this.replaceCharacterReferences(literal, valueStart) };
    }
    this.skipWhitespace();
    this.expect('>', 'Expected ">" to end the entity declaration.');
    // The first declaration of an entity is binding, and the predefined ones cannot change.
    if (!parameter && !this.entities.has(name) && !(name in PREDEFINED)) this.entities.set(name, entity);
  }

  /** Character references in an entity value are replaced where it is declared; entity references wait until it is used. */
  private replaceCharacterReferences(literal: string, literalStart: number): string {
    return literal.replace(/&(#?)([^;&]*);?/g, (match, hash: string, body: string, offset: number) => {
      const at = literalStart + offset;
      if (!match.endsWith(';')) throw new SyntaxProblem('Expected a reference such as "&amp;". Write "&" as "&amp;".', at);
      if (hash) return String.fromCodePoint(characterReference(body, at));
      if (!nameAt(body, 0) || nameAt(body, 0) !== body) {
        throw new SyntaxProblem('Expected a reference such as "&amp;". Write "&" as "&amp;".', at);
      }
      return match;
    });
  }

  /**
   * Replaces the references in text or an attribute value. Errors inside an entity's replacement text are reported
   * at `at`, where the outermost reference is.
   */
  private decode(raw: string, rawStart: number | null, context: Context, chain: string[], at: number): string {
    const literal = (piece: string) => {
      const lines = piece.replace(/\r\n?/g, '\n');
      return context === 'attribute' ? lines.replace(/[\t\n]/g, ' ') : lines;
    };
    if (!raw.includes('&') && !raw.includes('\r') && (context === 'text' || !/[\t\n]/.test(raw))) return raw;

    let out = '';
    let last = 0;
    for (let ampersand = raw.indexOf('&'); ampersand !== -1; ampersand = raw.indexOf('&', last)) {
      out += literal(raw.slice(last, ampersand));
      const where = rawStart === null ? at : rawStart + ampersand;
      const semicolon = raw.indexOf(';', ampersand);
      const body = semicolon === -1 ? '' : raw.slice(ampersand + 1, semicolon);
      if (body.startsWith('#')) {
        out += String.fromCodePoint(characterReference(body.slice(1), where));
      } else {
        const name = nameAt(body, 0);
        if (!name || name !== body) {
          const word = nameAt(raw, ampersand + 1);
          throw new SyntaxProblem(
            word ? `"&${word}" is missing its closing ";".` : 'A "&" must start a reference. Write it as "&amp;".',
            where,
          );
        }
        out += this.expandEntity(name, context, chain, rawStart === null ? at : where);
      }
      last = semicolon + 1;
    }
    return out + literal(raw.slice(last));
  }

  private expandEntity(name: string, context: Context, chain: string[], at: number): string {
    const predefined = PREDEFINED[name];
    if (predefined !== undefined) return predefined;
    const entity = this.entities.get(name);
    const reference = `&${name};`;
    if (!entity || entity.kind === 'unresolved') {
      if (this.dtdIncomplete || entity) {
        this.warn(`${reference} is not declared here. It may be declared in a DTD that is not read.`, at);
        return reference;
      }
      throw new SyntaxProblem(
        `Unknown entity ${reference}. XML only predefines &lt; &gt; &amp; &quot; and &apos;; others must be declared in the DOCTYPE.`,
        at,
      );
    }
    if (entity.kind === 'unparsed') throw new SyntaxProblem(`${reference} is an unparsed entity and cannot be used here.`, at);
    if (entity.kind === 'external') {
      if (context === 'attribute') {
        throw new SyntaxProblem(`${reference} is an external entity, which is not allowed in an attribute value.`, at);
      }
      this.warn(`${reference} is an external entity. It is never fetched and is kept as written.`, at);
      return reference;
    }
    if (chain.includes(name)) throw new SyntaxProblem(`The entity ${reference} refers to itself.`, at);
    this.expansions++;
    this.expandedLength += entity.value.length;
    if (this.expansions > MAX_ENTITY_EXPANSIONS || this.expandedLength > MAX_EXPANDED_LENGTH) {
      throw new SyntaxProblem(
        'Entities declared in the DOCTYPE expand to too much text, as in a "billion laughs" attack, so they are not expanded.',
        at,
      );
    }
    if (entity.value.includes('<')) {
      if (context === 'attribute') throw new SyntaxProblem(`${reference} contains "<", which is not allowed in an attribute value.`, at);
      this.warn(`${reference} contains markup, which is read as text.`, at);
    }
    return this.decode(entity.value, null, context, [...chain, name], at);
  }
}

function isWhitespace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}

/** The code point of a character reference's body, the part after `&#`. */
function characterReference(body: string, at: number): number {
  const valid = /^(?:[0-9]+|x[0-9a-fA-F]+)$/.test(body);
  const code = !valid ? NaN : body.startsWith('x') ? parseInt(body.slice(1), 16) : parseInt(body, 10);
  if (!valid || !isXmlCharacter(code)) {
    throw new SyntaxProblem(`"&#${body};" is not a character allowed in XML.`, at);
  }
  return code;
}

function unicodeName(code: number): string {
  return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
}

function lineAndColumn(text: string, index: number): { line: number; column: number } {
  const lines = text.slice(0, index).split(/\r\n|\n|\r/);
  return { line: lines.length, column: Array.from(lines[lines.length - 1]).length + 1 };
}
