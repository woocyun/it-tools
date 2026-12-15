import { decodeTextString, findToken, objectContaining, parsePdfDate, PdfReader, readObjectAt, type PdfValue } from './pdf';

const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const read = (text: string) => new PdfReader(bytes(text), 0).readValue();
const text = (value: PdfValue) => (value.kind === 'string' ? String.fromCharCode(...value.bytes) : null);

describe('PdfReader', () => {
  it('reads numbers, names, booleans, null and references', () => {
    expect(read('42')).toEqual({ kind: 'number', value: 42 });
    expect(read('-3.5')).toEqual({ kind: 'number', value: -3.5 });
    expect(read('/Sig')).toEqual({ kind: 'name', value: 'Sig' });
    expect(read('/A#20B')).toEqual({ kind: 'name', value: 'A B' });
    expect(read('true')).toEqual({ kind: 'boolean', value: true });
    expect(read('null')).toEqual({ kind: 'null' });
    expect(read('12 0 R')).toEqual({ kind: 'ref', number: 12, generation: 0 });
  });

  it('reads arrays where numbers are not references', () => {
    const value = read('[0 840 960 240]');
    expect(value.kind === 'array' && value.items.map((item) => (item.kind === 'number' ? item.value : null))).toEqual([0, 840, 960, 240]);
  });

  it('reads literal strings with escapes and balanced parentheses', () => {
    expect(text(read('(a\\(b\\)c (nested) \\\\ \\101\\n)'))).toBe('a(b)c (nested) \\ A\n');
    expect(text(read('(line\\\r\nbreak)'))).toBe('linebreak');
  });

  it('reads hexadecimal strings, ignoring whitespace and padding an odd digit', () => {
    const value = read('<41 42\n43 4>');
    expect(text(value)).toBe('ABC@');
    expect(value).toMatchObject({ start: 0, end: 12, hex: true });
  });

  it('reads nested dictionaries and records where they are', () => {
    const source = '<< /Type /Sig /V << /Inner [1 2 R] >> /Contents <00ff> >>';
    const value = read(source);
    if (value.kind !== 'dict') throw new Error('Expected a dictionary');
    expect([...value.entries.keys()]).toEqual(['Type', 'V', 'Contents']);
    expect(value.entries.get('Contents')).toMatchObject({ kind: 'string', start: source.indexOf('<00ff>'), end: source.indexOf('<00ff>') + 6 });
  });

  it('skips comments', () => {
    expect(read('% a comment\n  7')).toEqual({ kind: 'number', value: 7 });
  });

  it('rejects broken syntax', () => {
    expect(() => read('<< /A (unterminated')).toThrow('Unterminated');
    expect(() => read('<< 1 2 >>')).toThrow('Expected a name');
    expect(() => read('<zz>')).toThrow('Invalid character');
    expect(() => read('['.repeat(100))).toThrow('nested too deeply');
  });
});

describe('objects', () => {
  const file = bytes('%PDF-1.7\n1 0 obj\n<< /A (x) >>\nendobj\n12 3 obj\n<< /Len 3 >>\nstream\n/ByteRange\nendstream\nendobj\n');

  it('reads an object at a position', () => {
    expect(readObjectAt(file, 9)).toMatchObject({ number: 1, generation: 0 });
    expect(readObjectAt(file, String.fromCharCode(...file).indexOf('endobj'))).toBeNull();
  });

  it('finds the object around a position, but not inside a stream', () => {
    expect(objectContaining(file, file.indexOf(0x41))).toMatchObject({ number: 1, start: 9 });
    expect(objectContaining(file, String.fromCharCode(...file).indexOf('/Len'))).toMatchObject({ number: 12, generation: 3 });
    expect(objectContaining(file, String.fromCharCode(...file).indexOf('/ByteRange'))).toBeNull();
  });

  it('finds whole tokens only', () => {
    const sample = bytes('/Sig /SigFlags /Sig>>/Sig');
    expect(findToken(sample, '/Sig')).toEqual([0, 15, 21]);
  });
});

describe('text and dates', () => {
  it('decodes UTF-16BE, UTF-8 and PDFDocEncoding text strings', () => {
    expect(decodeTextString(Uint8Array.of(0xfe, 0xff, 0x00, 0x41, 0x00, 0xe9, 0x20, 0xac))).toBe('Aé€');
    expect(decodeTextString(Uint8Array.of(0xef, 0xbb, 0xbf, 0xc3, 0xa9))).toBe('é');
    expect(decodeTextString(Uint8Array.of(0x41, 0xe9, 0x80, 0xa0, 0x92))).toBe('Aé•€™');
  });

  it('reads PDF dates with and without time zones', () => {
    expect(parsePdfDate("D:20260102093000+01'00'")?.toISOString()).toBe('2026-01-02T08:30:00.000Z');
    expect(parsePdfDate("D:20260102093000-05'30")?.toISOString()).toBe('2026-01-02T15:00:00.000Z');
    expect(parsePdfDate('D:20260102093000Z')?.toISOString()).toBe('2026-01-02T09:30:00.000Z');
    expect(parsePdfDate('D:2026')?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(parsePdfDate('20260102')?.toISOString()).toBe('2026-01-02T00:00:00.000Z');
    expect(parsePdfDate('yesterday')).toBeNull();
  });
});
