import type { XmlAttribute, XmlDocument, XmlElement, XmlNode } from './types';

export type Indent = '2' | '4' | 'tab';

export type PrintOptions = {
  /** Null prints the document minified. */
  indent: Indent | null;
  /** Writes elements with no content as `<a/>`. Otherwise they keep the form they were written in. */
  collapseEmpty: boolean;
};

const INDENTS: Readonly<Record<Indent, string>> = { '2': '  ', '4': '    ', tab: '\t' };
const WHITESPACE = /^[ \t\r\n]*$/;

/**
 * Prints a document indented or minified. Only whitespace between tags changes, and only where it cannot be content:
 * - an element's whitespace-only text is replaced by layout only when it also has child elements, comments or
 *   processing instructions and no other text or CDATA;
 * - elements that mix text with other content, and everything under `xml:space="preserve"`, are printed as written;
 * - comments, CDATA sections, processing instructions, the XML declaration and the DOCTYPE are printed as written.
 *
 * Whitespace inside tags, between attributes, becomes a single space. Attribute values keep their quotes and text.
 */
export function printXml(document: XmlDocument, { indent, collapseEmpty }: PrintOptions): string {
  const out: string[] = [];
  const unit = indent === null ? null : INDENTS[indent];

  function writeStartTag(element: XmlElement): void {
    out.push('<', element.name);
    for (const attribute of element.attributes) out.push(' ', attributeText(attribute));
  }

  function writeAsWritten(node: XmlNode): void {
    switch (node.type) {
      case 'text':
        out.push(node.raw);
        return;
      case 'cdata':
        out.push('<![CDATA[', node.value, ']]>');
        return;
      case 'comment':
        out.push('<!--', node.value, '-->');
        return;
      case 'pi':
        out.push('<?', node.target, node.data, '?>');
        return;
      case 'declaration':
        out.push('<?xml', node.text, '?>');
        return;
      case 'doctype':
        out.push(node.raw);
        return;
      case 'element':
        writeStartTag(node);
        if (node.children.length === 0 && node.selfClosing) {
          out.push('/>');
          return;
        }
        out.push('>');
        node.children.forEach(writeAsWritten);
        out.push('</', node.name, '>');
    }
  }

  /** Writes an element at the current position; `depth` is its indentation level when printing indented. */
  function writeElement(element: XmlElement, depth: number, inheritedPreserve: boolean): void {
    const preserve = preservesSpace(element, inheritedPreserve);
    writeStartTag(element);
    if (element.children.length === 0) {
      out.push(collapseEmpty || element.selfClosing ? '/>' : `></${element.name}>`);
      return;
    }
    out.push('>');
    if (preserve || !hasLayoutOnly(element)) {
      element.children.forEach(writeAsWritten);
    } else {
      const childPad = unit === null ? null : '\n' + unit.repeat(depth + 1);
      for (const child of element.children) {
        if (child.type === 'text') continue;
        if (childPad !== null) out.push(childPad);
        if (child.type === 'element') writeElement(child, depth + 1, preserve);
        else writeAsWritten(child);
      }
      if (unit !== null) out.push('\n', unit.repeat(depth));
    }
    out.push('</', element.name, '>');
  }

  document.nodes.forEach((node, n) => {
    if (n > 0 && unit !== null) out.push('\n');
    if (node.type === 'element') writeElement(node, 0, false);
    else writeAsWritten(node);
  });
  return out.join('');
}

/**
 * The elements whose content `printXml` leaves as written because it mixes text with other content or is under
 * `xml:space="preserve"`. Elements inside one of them are not counted again.
 */
export function countKeptAsWritten(document: XmlDocument): number {
  let count = 0;
  const visit = (element: XmlElement, inheritedPreserve: boolean) => {
    const preserve = preservesSpace(element, inheritedPreserve);
    if (element.children.length === 0) return;
    if (preserve || isMixed(element)) {
      count++;
      return;
    }
    for (const child of element.children) if (child.type === 'element') visit(child, preserve);
  };
  visit(document.root, false);
  return count;
}

/** The attribute as `name="value"`, with the value as written and in its own quotes. */
export function attributeText(attribute: XmlAttribute): string {
  return `${attribute.name}=${attribute.quote}${attribute.raw}${attribute.quote}`;
}

/** Whether `xml:space` asks for the element's whitespace to be kept, given its parent's setting. */
export function preservesSpace(element: XmlElement, inherited: boolean): boolean {
  const space = element.attributes.find((attribute) => attribute.name === 'xml:space');
  if (space?.value === 'preserve') return true;
  if (space?.value === 'default') return false;
  return inherited;
}

/** Whether the element's text is only whitespace between child elements, comments or processing instructions. */
function hasLayoutOnly(element: XmlElement): boolean {
  let markup = false;
  for (const child of element.children) {
    if (child.type === 'cdata') return false;
    if (child.type === 'text') {
      if (!WHITESPACE.test(child.raw)) return false;
    } else {
      markup = true;
    }
  }
  return markup;
}

/** Whether the element has both text (or CDATA) and other content, so that its whitespace may matter. */
function isMixed(element: XmlElement): boolean {
  const markup = element.children.some((child) => child.type !== 'text' && child.type !== 'cdata');
  return markup && !hasLayoutOnly(element);
}
