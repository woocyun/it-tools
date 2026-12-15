/**
 * An XML document as it was written. Text keeps its source form next to its
 * decoded value, and comments, CDATA sections, processing instructions, the
 * XML declaration and the DOCTYPE are kept, so a document can be printed again
 * without changing any of its content.
 */
export type XmlDocument = {
  /** Everything outside the root element, in order, and the root element itself. Whitespace between them is not kept. */
  nodes: XmlTopLevelNode[];
  root: XmlElement;
};

export type XmlTopLevelNode = XmlDeclaration | XmlDoctype | XmlComment | XmlProcessingInstruction | XmlElement;

export type XmlContent = XmlElement | XmlText | XmlCData | XmlComment | XmlProcessingInstruction;

export type XmlNode = XmlTopLevelNode | XmlContent;

export type XmlElement = {
  type: 'element';
  /** The qualified name, prefix included, such as `soap:Body`. */
  name: string;
  attributes: XmlAttribute[];
  children: XmlContent[];
  /** Whether it was written as `<a/>`. Only meaningful when it has no children. */
  selfClosing: boolean;
};

export type XmlAttribute = {
  name: string;
  /** The value between the quotes, as written, with its references. */
  raw: string;
  /** The value as an XML processor reports it: references replaced and whitespace characters turned into spaces. */
  value: string;
  quote: '"' | "'";
};

export type XmlText = {
  type: 'text';
  /** The text as written, with its references and line endings. */
  raw: string;
  /** The text as an XML processor reports it: references replaced and line endings turned into `\n`. */
  value: string;
};

export type XmlCData = {
  type: 'cdata';
  /** What is between `<![CDATA[` and `]]>`. */
  value: string;
};

export type XmlComment = {
  type: 'comment';
  /** What is between `<!--` and `-->`. */
  value: string;
};

export type XmlProcessingInstruction = {
  type: 'pi';
  target: string;
  /** Everything between the target and `?>`, as written, so it starts with the whitespace after the target. */
  data: string;
};

export type XmlDeclaration = {
  type: 'declaration';
  /** Everything between `<?xml` and `?>`, as written, such as ` version="1.0" encoding="UTF-8"`. */
  text: string;
};

export type XmlDoctype = {
  type: 'doctype';
  /** The root element name it declares. */
  name: string;
  /** The whole declaration, from `<!DOCTYPE` to its closing `>`, internal subset included. */
  raw: string;
};

export type XmlProblem = {
  message: string;
  /** Counted from 1. */
  line: number;
  /** Counted from 1, in characters. */
  column: number;
};
