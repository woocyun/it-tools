import { parseJson } from '@/json/parse';
import { jsonToYamlValue } from '@/yaml/from-json';
import { valueToYaml, type ValueToYamlOptions } from '@/yaml/stringify';

export type ConvertResult = { kind: 'empty' } | { kind: 'error'; message: string } | { kind: 'ok'; yaml: string };

/** Reads JSON and writes it as one YAML 1.2 document, keeping the order of keys and every digit of numbers. */
export function convertJsonToYaml(input: string, options: ValueToYamlOptions): ConvertResult {
  const parsed = parseJson(input);
  if (!parsed.ok) {
    const { line, column, message } = parsed.error;
    return { kind: 'error', message: `Line ${line}, column ${column}: ${message}` };
  }
  if (parsed.node === null) return { kind: 'empty' };
  const value = jsonToYamlValue(parsed.node);
  if (!value.ok) return { kind: 'error', message: value.message };
  return { kind: 'ok', yaml: valueToYaml(value.value, options) };
}
