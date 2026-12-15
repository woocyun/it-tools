import { readCsv } from '@/csv/read';
import type { WriteOptions } from '@/csv/write';
import { parseJson, type JsonNode } from '@/json/parse';
import { printJson } from '@/json/print';

import { rowsToJson } from './csv-to-json';
import { jsonToTable, tableToCsv, type Table, type TableOptions } from './json-to-csv';

const defaults: TableOptions = { nested: 'flatten', nullAsEmpty: true, escapeFormulas: false };
const lf: WriteOptions = { delimiter: ',', lineEnding: '\n' };

function node(text: string): JsonNode {
  const result = parseJson(text);
  if (!result.ok || result.node === null) throw new Error('The test input is not JSON');
  return result.node;
}

function table(text: string, options: Partial<TableOptions> = {}): Table {
  const result = jsonToTable(node(text), { ...defaults, ...options });
  if (!result.ok) throw new Error(result.message);
  return result.table;
}

function csv(text: string, options: Partial<TableOptions> = {}, write: WriteOptions = lf, header = true): string {
  return tableToCsv(table(text, options), header, write);
}

function shapeError(text: string): string {
  const result = jsonToTable(node(text), defaults);
  if (result.ok) throw new Error('Expected an error');
  return result.message;
}

describe('jsonToTable', () => {
  it('makes a row per object, with the union of keys in first-seen order', () => {
    expect(csv('[{"a":1,"b":2},{"c":3,"a":4},{"b":5}]')).toBe('a,b,c\n1,2,\n4,,3\n,5,');
  });

  it('reads a single object as one row', () => {
    expect(csv('{"name":"Ada","born":1815}')).toBe('name,born\nAda,1815');
  });

  it('writes arrays of arrays as given, filling out short rows', () => {
    const result = table('[["x","y"],[1,2,3],[]]');
    expect(result.header).toBeNull();
    expect(result.rows).toEqual([
      ['x', 'y', ''],
      ['1', '2', '3'],
      ['', '', ''],
    ]);
    expect(tableToCsv(result, true, lf)).toBe('x,y,\n1,2,3\n,,');
  });

  it('gives no rows for an empty array', () => {
    expect(table('[]')).toEqual({ header: [], rows: [], formulaCells: 0, rowsWithClashes: 0 });
    expect(csv('[]')).toBe('');
  });

  it('writes strings without quotes or escapes, and other values as written', () => {
    expect(csv('[{"s":"tab\\there \\u00e9 \\"q\\"","t":true,"f":false,"n":-1.5e3}]')).toBe(
      `s,t,f,n\n"tab\there ${String.fromCharCode(0xe9)} ""q""",true,false,-1.5e3`,
    );
  });

  it('keeps every digit of large numbers', () => {
    expect(csv('[{"id":12345678901234567890123},{"id":0.1000000000000000000001}]')).toBe(
      'id\n12345678901234567890123\n0.1000000000000000000001',
    );
  });

  it('writes null as an empty cell, or as null when asked', () => {
    expect(csv('[{"a":null,"b":1}]')).toBe('a,b\n,1');
    expect(csv('[{"a":null,"b":1}]', { nullAsEmpty: false })).toBe('a,b\nnull,1');
    expect(csv('[[null,{"x":null}]]', { nullAsEmpty: false })).toBe('null,"{""x"":null}"');
  });

  it('flattens nested objects into dotted column names', () => {
    const text = '[{"id":1,"address":{"city":"Paris","geo":{"lat":48.8}}},{"id":2,"address":{"zip":"75001"}}]';
    expect(csv(text)).toBe('id,address.city,address.geo.lat,address.zip\n1,Paris,48.8,\n2,,,75001');
  });

  it('keeps nested objects as JSON text when asked', () => {
    const text = '[{"id":1,"address":{"city":"Paris", "geo" : {"lat":48.8}}}]';
    expect(csv(text, { nested: 'json' })).toBe('id,address\n1,"{""city"":""Paris"",""geo"":{""lat"":48.8}}"');
  });

  it('writes an empty object as {} when flattening', () => {
    expect(csv('[{"a":{}},{"a":{"b":1}}]')).toBe('a,a.b\n{},\n,1');
  });

  it('writes arrays inside a row as JSON text', () => {
    expect(csv('[{"tags":["a", "b"],"n":[1, [2]]}]')).toBe('tags,n\n"[""a"",""b""]","[1,[2]]"');
  });

  it('flattens deeply nested objects without running out of stack', () => {
    const depth = 20_000;
    const text = `[${'{"a":'.repeat(depth)}1${'}'.repeat(depth)}]`;
    const result = table(text);
    expect(result.header?.[0]).toBe(Array(depth).fill('a').join('.'));
    expect(result.rows).toEqual([['1']]);
  });

  it('notes rows in which two values go to the same column, keeping the last', () => {
    const result = table('[{"a.b":1,"a":{"b":2}},{"a.b":3},{"x":1,"x":2}]');
    expect(result.header).toEqual(['a.b', 'x']);
    expect(result.rows).toEqual([
      ['2', ''],
      ['3', ''],
      ['', '2'],
    ]);
    expect(result.rowsWithClashes).toBe(2);
  });

  it('can leave the header row out', () => {
    expect(csv('[{"a":1},{"a":2}]', {}, lf, false)).toBe('1\n2');
  });

  it('uses the chosen delimiter and line ending', () => {
    const text = '[{"a":"x;y","b":"p,q"},{"a":"t\\tu","b":2}]';
    expect(csv(text, {}, { delimiter: ';', lineEnding: '\r\n' })).toBe('a;b\r\n"x;y";p,q\r\nt\tu;2');
    expect(csv(text, {}, { delimiter: '\t', lineEnding: '\n' })).toBe('a\tb\nx;y\tp,q\n"t\tu"\t2');
    expect(csv(text, {}, { delimiter: ',', lineEnding: '\r\n' })).toBe('a,b\r\nx;y,"p,q"\r\nt\tu,2');
  });

  it('counts text that looks like a formula, and escapes it when asked', () => {
    const text = '[{"=key":"=1+1","n":-5,"s":"-5","t":"@me"},{"=key":"plain"}]';
    const plain = table(text);
    expect(plain.formulaCells).toBe(4);
    expect(tableToCsv(plain, true, lf)).toBe('=key,n,s,t\n=1+1,-5,-5,@me\nplain,,,');
    expect(csv(text, { escapeFormulas: true })).toBe("'=key,n,s,t\n'=1+1,-5,'-5,'@me\nplain,,,");
    expect(table('[["+1",1]]', { escapeFormulas: true }).rows).toEqual([["'+1", '1']]);
  });

  it('says what shape is expected', () => {
    expect(shapeError('"text"')).toBe(
      'Expected an array of objects, a single object, or an array of arrays. This is a single value.',
    );
    expect(shapeError('42')).toMatch(/This is a single value\.$/);
    expect(shapeError('[1,2]')).toMatch(/Item 1 of the array is a number\.$/);
    expect(shapeError('[{"a":1},[1]]')).toMatch(/Item 2 of the array is an array\.$/);
    expect(shapeError('[[1],{"a":1}]')).toMatch(/Item 2 of the array is an object\.$/);
    expect(shapeError('[{"a":1},null]')).toMatch(/Item 2 of the array is null\.$/);
    expect(shapeError('[{"a":1},"x"]')).toMatch(/Item 2 of the array is a string\.$/);
    expect(shapeError('[true]')).toMatch(/Item 1 of the array is true\.$/);
  });
});

function readRows(text: string, delimiter: WriteOptions['delimiter'] = ',') {
  const result = readCsv(text, delimiter);
  if (!result.ok) throw new Error(result.error.message);
  return result.rows;
}

function toJson(text: string, detectTypes = false): string | null {
  return printJson(rowsToJson(readRows(text), { detectTypes }).node, { indent: null, sortKeys: false });
}

describe('rowsToJson', () => {
  it('takes keys from the first record and keeps every value as a string', () => {
    expect(toJson('name,age\nAda,36\n"Lovelace, A.",')).toBe(
      '[{"name":"Ada","age":"36"},{"name":"Lovelace, A.","age":""}]',
    );
  });

  it('detects numbers, true, false and null when asked, keeping every digit', () => {
    expect(toJson('a,b,c,d,e,f,g\n12345678901234567890123,true,null,,007,1.5e3,False', true)).toBe(
      '[{"a":12345678901234567890123,"b":true,"c":null,"d":null,"e":"007","f":1.5e3,"g":"False"}]',
    );
  });

  it('escapes text for JSON', () => {
    expect(toJson('k\n"say ""hi""\nnext\tline"')).toBe('[{"k":"say \\"hi\\"\\nnext\\tline"}]');
  });

  it('fills out short records and leaves out extra fields', () => {
    const result = rowsToJson(readRows('a,b\n1\n1,2,3\n1,2'), { detectTypes: false });
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe(
      '[{"a":"1","b":""},{"a":"1","b":"2"},{"a":"1","b":"2"}]',
    );
    expect(result).toMatchObject({ rows: 3, columns: 2, unevenRows: 2, repeatedNames: [] });
  });

  it('reports repeated column names', () => {
    const result = rowsToJson(readRows('a,b,a,a'), { detectTypes: false });
    expect(result.repeatedNames).toEqual(['a']);
    expect(printJson(result.node, { indent: null, sortKeys: false })).toBe('[]');
  });

  it('gives an empty array for no records', () => {
    expect(rowsToJson([], { detectTypes: true })).toMatchObject({ rows: 0, columns: 0 });
  });
});

describe('round trips', () => {
  it('JSON to CSV to JSON keeps flat string values', () => {
    const json = '[{"name":"Ada","note":"a, \\"quoted\\"\\r\\nline"},{"name":"","note":"=1"}]';
    for (const delimiter of [',', ';', '\t'] as const) {
      for (const lineEnding of ['\r\n', '\n'] as const) {
        const text = tableToCsv(table(json), true, { delimiter, lineEnding });
        const back = rowsToJson(readRows(text, delimiter), { detectTypes: false });
        expect(printJson(back.node, { indent: null, sortKeys: false })).toBe(json);
      }
    }
  });

  it('JSON to CSV to JSON keeps numbers, booleans and null with type detection', () => {
    const json = '[{"id":98765432109876543210,"ok":true,"x":null,"f":-0.5}]';
    const text = tableToCsv(table(json), true, lf);
    expect(toJson(text, true)).toBe(json);
  });

  it('CSV to JSON to CSV gives the same text', () => {
    const text = 'a,b,c\r\n1,"two, three","say ""hi"""\r\n,"multi\r\nline",x';
    const json = printJson(rowsToJson(readRows(text), { detectTypes: false }).node, { indent: '2', sortKeys: false });
    expect(tableToCsv(table(json ?? ''), true, { delimiter: ',', lineEnding: '\r\n' })).toBe(text);
  });
});
