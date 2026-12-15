import { parseJson } from '@/json/parse';
import { jsonToXml, type JsonToXmlOptions, type RenamedKey } from '@/xml/json-mapping';

export type ConvertResult =
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; xml: string; root: string; wrapped: boolean; renamed: RenamedKey[] };

/** Reads JSON and writes it as XML with the mapping in `src/xml/json-mapping.ts`. */
export function convertJsonToXml(input: string, options: JsonToXmlOptions): ConvertResult {
  const parsed = parseJson(input);
  if (!parsed.ok) {
    const { line, column, message } = parsed.error;
    return { kind: 'error', message: `Line ${line}, column ${column}: ${message}` };
  }
  if (parsed.node === null) return { kind: 'empty' };
  const result = jsonToXml(parsed.node, options);
  if (!result.ok) return { kind: 'error', message: result.message };
  const { xml, root, wrapped, renamed } = result;
  return { kind: 'ok', xml, root, wrapped, renamed };
}

/** The most renamed keys listed by name. */
const MAX_LISTED = 3;

/** A line about keys that were not valid XML names, or null if there were none. */
export function renamedNote(renamed: RenamedKey[]): string | null {
  if (renamed.length === 0) return null;
  const listed = renamed
    .slice(0, MAX_LISTED)
    .map(({ key, name }) => `"${key}" as <${name}>`)
    .join(', ');
  const more = renamed.length > MAX_LISTED ? ` and ${(renamed.length - MAX_LISTED).toLocaleString('en-US')} more` : '';
  const one = renamed.length === 1;
  return `${one ? 'A key is' : `${renamed.length.toLocaleString('en-US')} keys are`} not ${one ? 'a valid XML name' : 'valid XML names'}, so ${one ? 'it is' : 'they are'} written with _ in place of other characters: ${listed}${more}.`;
}
