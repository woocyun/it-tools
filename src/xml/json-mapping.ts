/**
 * One mapping between JSON and XML, used in both directions.
 *
 * JSON to XML (`jsonToXml`):
 * - An object's keys become child elements, in key order. A key that appears twice gives two elements.
 * - An array gives one element per item, each with the array's key as its name. An empty array gives none. An array
 *   that is itself an item of an array, or the whole document, becomes an element whose items are `<item>` elements.
 * - A key starting with `@` becomes an attribute: `{"@id": 7}` is `id="7"`. Its value must be a string, number,
 *   `true` or `false`.
 * - The key `#text` holds text content, written where the key is among the other keys. Its value must be a string,
 *   number, `true` or `false`.
 * - A string becomes text; `""` becomes an empty element written `<a></a>`. Numbers keep the digits they were
 *   written with, and `true` and `false` are written as words. `null` becomes an empty element written `<a/>`, and so
 *   does `{}`.
 * - A key that is not a valid XML name keeps its valid characters: every other character becomes `_`, `_` goes in
 *   front of a first character that cannot start a name (a digit, `-` or `.`), and the empty key becomes `_`. A colon
 *   is kept only between a prefix and a local name, as in `soap:Body`. Every renamed key is reported.
 * - A document that is a single object with one key, whose value is not an array and whose key is not an attribute
 *   or `#text`, uses that key as the root element. Anything else is put inside a root element whose name is given.
 * - Text and attribute values are escaped; carriage returns are written as `&#13;` so they survive parsing.
 *   Characters XML cannot hold (most control characters) and nesting deeper than the XML parser reads are refused.
 *
 * XML to JSON (`xmlToJson`) reverses it, and always gives an object with one key, the root element's name:
 * - An element with no attributes and no child elements becomes its text: `<a/>` is `null`, `<a></a>` is `""`.
 * - Any other element becomes an object: attributes first as `@name` keys, then child elements and `#text` in the
 *   order they first appear. Child elements with the same name become one array, even if other elements come between
 *   them. With `alwaysArrays`, every child element's value is an array, even when it appears once.
 * - Text and CDATA sections are joined into one `#text`, in document order. Text that is only whitespace is left out
 *   of an element that has child elements, since it is layout.
 * - With `types`, text and attribute values that are exactly a JSON number, `true` or `false` become that value;
 *   otherwise every value is a string.
 * - Comments, processing instructions, the XML declaration and the DOCTYPE are left out; comments and processing
 *   instructions are counted. Names are kept as written, prefixes included, and `xmlns` attributes are ordinary
 *   `@xmlns` keys: namespaces are not resolved.
 *
 * JSON to XML to JSON (with `types`) gives back the same JSON, under the root element's key if a root element was
 * added, except where the steps above meet: strings that look like numbers or `true`/`false` come back as those
 * values, `{}` comes back as `null`, an empty array and its key are lost, an array of one item comes back as the item
 * (unless `alwaysArrays`), an array inside an array comes back as an object of `item` keys, an object holding only
 * `#text` comes back as the text, a repeated key's elements are gathered where it first appears, whitespace-only
 * `#text` next to elements is lost, and renamed keys keep their new names.
 */
import type { JsonArray, JsonNode, JsonObject } from '@/json/parse';

import { escapeAttribute, escapeText } from './escape';
import { ILLEGAL_CHARACTER, isName } from './names';
import { MAX_DEPTH } from './parse';
import { printXml, type Indent } from './print';
import type { XmlAttribute, XmlContent, XmlDocument, XmlElement, XmlTopLevelNode } from './types';

export type JsonToXmlOptions = {
  /** The root element's name when the JSON does not give one. */
  rootName: string;
  /** Null minifies. */
  indent: Indent | null;
  /** Start with `<?xml version="1.0" encoding="UTF-8"?>`. */
  declaration: boolean;
};

export type RenamedKey = { key: string; name: string };

export type JsonToXmlResult =
  | {
      ok: true;
      xml: string;
      /** The root element's name. */
      root: string;
      /** Whether the root element was added around the JSON, using `rootName`. */
      wrapped: boolean;
      /** Keys that were not valid XML names and the names used instead, each once, in the order first met. */
      renamed: RenamedKey[];
    }
  | { ok: false; message: string };

export type XmlToJsonOptions = {
  /** Read text that is exactly a JSON number, `true` or `false` as that value instead of a string. */
  types: boolean;
  /** Make every child element's value an array, even when the element appears once. */
  alwaysArrays: boolean;
};

export type XmlToJsonResult = {
  /** An object with one key, the root element's name. */
  node: JsonObject;
  /** Comments left out. */
  comments: number;
  /** Processing instructions left out. */
  processingInstructions: number;
};

export const ATTRIBUTE_PREFIX = '@';
export const TEXT_KEY = '#text';
/** The name of the elements that hold the items of an array inside an array, or of a whole document that is one. */
export const ITEM_NAME = 'item';

const DECLARATION = ' version="1.0" encoding="UTF-8"';
const NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;
const WHITESPACE = /^[ \t\r\n]*$/;

class MappingProblem extends Error {}

/** Writes JSON, as read by `parseJson`, as an XML document. */
export function jsonToXml(node: JsonNode, { rootName, indent, declaration }: JsonToXmlOptions): JsonToXmlResult {
  const renamed = new Map<string, string>();

  function elementName(key: string): string {
    const name = toXmlName(key);
    if (name !== key && !renamed.has(key)) renamed.set(key, name);
    return name;
  }

  function makeElement(name: string, value: JsonNode, path: string, depth: number): XmlElement {
    if (depth > MAX_DEPTH) {
      throw new MappingProblem(`${path}: nested more than ${MAX_DEPTH} elements deep, more than XML readers here take.`);
    }
    const element: XmlElement = { type: 'element', name, attributes: [], children: [], selfClosing: false };
    if (typeof value === 'string') {
      if (value === 'null') element.selfClosing = true;
      else {
        const text = scalarText(value);
        if (text !== '') element.children.push(textNode(text, path));
      }
    } else if (value.type === 'array') {
      value.values.forEach((item, n) => {
        element.children.push(makeElement(ITEM_NAME, item, `${path}[${n}]`, depth + 1));
      });
      element.selfClosing = element.children.length === 0;
    } else {
      value.keys.forEach((source, n) => {
        const key = decodeString(source);
        const member = value.values[n];
        const memberPath = `${path}.${key}`;
        if (key.startsWith(ATTRIBUTE_PREFIX)) {
          addAttribute(element, elementName(key.slice(1)), member, memberPath);
        } else if (key === TEXT_KEY) {
          const text = scalarOf(member, memberPath, 'text');
          if (text !== '') element.children.push(textNode(text, memberPath));
        } else {
          appendMember(element.children, elementName(key), member, memberPath, depth + 1);
        }
      });
      element.selfClosing = element.children.length === 0;
    }
    return element;
  }

  function appendMember(children: XmlContent[], name: string, value: JsonNode, path: string, depth: number) {
    if (typeof value !== 'string' && value.type === 'array') {
      value.values.forEach((item, n) => children.push(makeElement(name, item, `${path}[${n}]`, depth)));
    } else {
      children.push(makeElement(name, value, path, depth));
    }
  }

  try {
    let root: XmlElement;
    let wrapped = false;
    const single = typeof node !== 'string' && node.type === 'object' && node.keys.length === 1 ? node : null;
    const key = single ? decodeString(single.keys[0]) : null;
    const value = single?.values[0];
    if (
      single &&
      key !== null &&
      value !== undefined &&
      !key.startsWith(ATTRIBUTE_PREFIX) &&
      key !== TEXT_KEY &&
      !(typeof value !== 'string' && value.type === 'array')
    ) {
      root = makeElement(elementName(key), value, key, 1);
    } else {
      if (rootName === '') return { ok: false, message: 'Enter a name for the root element.' };
      if (!isElementName(rootName)) {
        return { ok: false, message: `"${rootName}" is not a valid XML element name for the root.` };
      }
      wrapped = true;
      root = makeElement(rootName, node, rootName, 1);
    }
    const nodes: XmlTopLevelNode[] = declaration ? [{ type: 'declaration', text: DECLARATION }, root] : [root];
    const document: XmlDocument = { nodes, root };
    return {
      ok: true,
      xml: printXml(document, { indent, collapseEmpty: false }),
      root: root.name,
      wrapped,
      renamed: [...renamed].map(([from, name]) => ({ key: from, name })),
    };
  } catch (error) {
    if (error instanceof MappingProblem) return { ok: false, message: error.message };
    throw error;
  }
}

function addAttribute(element: XmlElement, name: string, value: JsonNode, path: string) {
  const text = scalarOf(value, path, 'attribute');
  checkCharacters(text, path);
  if (element.attributes.some((attribute) => attribute.name === name)) {
    throw new MappingProblem(`${path}: the attribute "${name}" appears twice in one element.`);
  }
  const attribute: XmlAttribute = { name, raw: escapeAttribute(text, '"'), value: text, quote: '"' };
  element.attributes.push(attribute);
}

/** The text of a value that must be a string, number, `true` or `false`. */
function scalarOf(value: JsonNode, path: string, what: 'attribute' | 'text'): string {
  const holder = what === 'attribute' ? 'An attribute' : '#text';
  if (typeof value !== 'string') {
    throw new MappingProblem(
      `${path}: ${holder} can only hold a string, number, true or false, not ${value.type === 'array' ? 'an array' : 'an object'}.`,
    );
  }
  if (value === 'null') {
    throw new MappingProblem(`${path}: ${holder} can only hold a string, number, true or false, not null.`);
  }
  return scalarText(value);
}

/** A string's decoded text, or a number's or `true`/`false`'s source text. */
function scalarText(source: string): string {
  return source.startsWith('"') ? decodeString(source) : source;
}

function textNode(text: string, path: string): XmlContent {
  checkCharacters(text, path);
  return { type: 'text', raw: escapeText(text).replace(/\r/g, '&#13;'), value: text };
}

function checkCharacters(text: string, path: string) {
  const match = ILLEGAL_CHARACTER.exec(text);
  if (match) {
    const code = match[0].codePointAt(0) ?? 0;
    throw new MappingProblem(
      `${path}: holds U+${code.toString(16).toUpperCase().padStart(4, '0')}, a character XML cannot hold.`,
    );
  }
}

function decodeString(source: string): string {
  return source.includes('\\') ? (JSON.parse(source) as string) : source.slice(1, -1);
}

/** Whether a name can be used for an element or attribute as it is: an XML name with at most one colon, inside it. */
export function isElementName(name: string): boolean {
  if (!isName(name)) return false;
  const colon = name.indexOf(':');
  return colon === -1 || (colon > 0 && colon < name.length - 1 && name.indexOf(':', colon + 1) === -1);
}

/** The key itself if it is a valid name, or the fallback described at the top of this file. */
export function toXmlName(key: string): string {
  if (isElementName(key)) return key;
  if (key === '') return '_';
  let name = '';
  for (const char of key) {
    if (char === ':') name += '_';
    else if (name === '') name += isName(char) ? char : isName(`_${char}`) ? `_${char}` : '_';
    else name += isName(`a${char}`) ? char : '_';
  }
  return name;
}

/** Reads an XML document, as `parseXml` gives it, as JSON. */
export function xmlToJson(document: XmlDocument, { types, alwaysArrays }: XmlToJsonOptions): XmlToJsonResult {
  let comments = 0;
  let processingInstructions = 0;

  function scalar(text: string): string {
    if (types && (text === 'true' || text === 'false' || NUMBER.test(text))) return text;
    return JSON.stringify(text);
  }

  function convert(element: XmlElement): JsonNode {
    let hasElements = false;
    for (const child of element.children) {
      if (child.type === 'element') hasElements = true;
      else if (child.type === 'comment') comments++;
      else if (child.type === 'pi') processingInstructions++;
    }

    if (!hasElements && element.attributes.length === 0) {
      if (element.children.length === 0 && element.selfClosing) return 'null';
      return scalar(textOf(element.children));
    }

    const object: JsonObject = { type: 'object', keys: [], values: [] };
    for (const attribute of element.attributes) {
      object.keys.push(JSON.stringify(ATTRIBUTE_PREFIX + attribute.name));
      object.values.push(scalar(attribute.value));
    }
    const groups = new Map<string, { index: number; array: JsonArray | null }>();
    let textIndex = -1;
    let text = '';
    for (const child of element.children) {
      if (child.type === 'element') {
        const value = convert(child);
        const group = groups.get(child.name);
        if (group === undefined) {
          const array: JsonArray | null = alwaysArrays ? { type: 'array', values: [value] } : null;
          groups.set(child.name, { index: object.values.length, array });
          object.keys.push(JSON.stringify(child.name));
          object.values.push(array ?? value);
        } else if (group.array) {
          group.array.values.push(value);
        } else {
          group.array = { type: 'array', values: [object.values[group.index], value] };
          object.values[group.index] = group.array;
        }
      } else if (child.type === 'text' || child.type === 'cdata') {
        if (child.type === 'text' && hasElements && WHITESPACE.test(child.value)) continue;
        if (child.value === '') continue;
        if (textIndex === -1) {
          textIndex = object.values.length;
          object.keys.push(JSON.stringify(TEXT_KEY));
          object.values.push('');
        }
        text += child.value;
      }
    }
    if (textIndex !== -1) object.values[textIndex] = scalar(text);
    return object;
  }

  for (const node of document.nodes) {
    if (node.type === 'comment') comments++;
    else if (node.type === 'pi') processingInstructions++;
  }
  const node: JsonObject = {
    type: 'object',
    keys: [JSON.stringify(document.root.name)],
    values: [convert(document.root)],
  };
  return { node, comments, processingInstructions };
}

function textOf(children: XmlContent[]): string {
  let text = '';
  for (const child of children) if (child.type === 'text' || child.type === 'cdata') text += child.value;
  return text;
}
