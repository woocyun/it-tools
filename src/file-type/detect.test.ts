import { detectFileType, isPreviewableImage, typeFromContent, typeFromMime, typeFromName } from './detect';

const bytes = (...parts: (string | number[])[]) => {
  const out: number[] = [];
  for (const part of parts) {
    if (typeof part === 'string') for (const character of part) out.push(character.charCodeAt(0));
    else out.push(...part);
  }
  return Uint8Array.from(out);
};

const mimeOf = (data: Uint8Array) => typeFromContent(data)?.mime ?? null;

describe('typeFromContent', () => {
  it.each([
    ['PNG', bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13], 'IHDR'), 'image/png'],
    ['JPEG', bytes([0xff, 0xd8, 0xff, 0xe0, 0, 16], 'JFIF'), 'image/jpeg'],
    ['GIF', bytes('GIF89a', [1, 0, 1, 0]), 'image/gif'],
    ['WebP', bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 '), 'image/webp'],
    ['WAV', bytes('RIFF', [0, 0, 0, 0], 'WAVEfmt '), 'audio/wav'],
    ['AVI', bytes('RIFF', [0, 0, 0, 0], 'AVI LIST'), 'video/x-msvideo'],
    ['PDF', bytes('%PDF-1.7\n'), 'application/pdf'],
    ['gzip', bytes([0x1f, 0x8b, 8, 0]), 'application/gzip'],
    ['bzip2', bytes('BZh91AY&SY'), 'application/x-bzip2'],
    ['xz', bytes([0xfd], '7zXZ', [0]), 'application/x-xz'],
    ['7-Zip', bytes('7z', [0xbc, 0xaf, 0x27, 0x1c]), 'application/x-7z-compressed'],
    ['RAR', bytes('Rar!', [0x1a, 0x07, 0]), 'application/vnd.rar'],
    ['SQLite', bytes('SQLite format 3', [0]), 'application/vnd.sqlite3'],
    ['WebAssembly', bytes([0], 'asm', [1, 0, 0, 0]), 'application/wasm'],
    ['ELF', bytes([0x7f], 'ELF', [2, 1, 1]), 'application/x-elf'],
    ['Mach-O', bytes([0xcf, 0xfa, 0xed, 0xfe, 7, 0, 0, 1]), 'application/x-mach-binary'],
    ['Windows executable', bytes('MZ', [0x90, 0]), 'application/vnd.microsoft.portable-executable'],
    ['BMP', bytes('BM', [0x36, 0, 0, 0, 0, 0, 0, 0, 0x36, 0, 0, 0]), 'image/bmp'],
    ['ICO', bytes([0, 0, 1, 0, 1, 0, 16, 16]), 'image/vnd.microsoft.icon'],
    ['TIFF', bytes('II*', [0, 8, 0, 0, 0]), 'image/tiff'],
    ['Photoshop', bytes('8BPS', [0, 1]), 'image/vnd.adobe.photoshop'],
    ['MP3 with ID3', bytes('ID3', [4, 0, 0]), 'audio/mpeg'],
    ['MP3 frame', bytes([0xff, 0xfb, 0x90, 0x64]), 'audio/mpeg'],
    ['FLAC', bytes('fLaC', [0, 0, 0, 34]), 'audio/flac'],
    ['Ogg', bytes('OggS', [0, 2]), 'audio/ogg'],
    ['MIDI', bytes('MThd', [0, 0, 0, 6]), 'audio/midi'],
    ['AIFF', bytes('FORM', [0, 0, 0, 0], 'AIFF'), 'audio/x-aiff'],
    ['WebM', bytes([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84], 'webm'), 'video/webm'],
    ['Matroska', bytes([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x88], 'matroska'), 'video/matroska'],
    ['WOFF2', bytes('wOF2', [0, 1, 0, 0]), 'font/woff2'],
    ['TrueType', bytes([0, 1, 0, 0, 0, 0x0f, 0, 0x80]), 'font/ttf'],
    ['OpenType', bytes('OTTO', [0, 0x0c]), 'font/otf'],
    ['RTF', bytes('{\\rtf1\\ansi'), 'application/rtf'],
    ['PostScript', bytes('%!PS-Adobe-3.0'), 'application/postscript'],
  ])('finds %s', (_name, data, mime) => {
    expect(mimeOf(data)).toBe(mime);
  });

  it('reads the brands of ISO media files', () => {
    const ftyp = (major: string, ...compatible: string[]) =>
      bytes([0, 0, 0, 16 + compatible.length * 4], 'ftyp', major, [0, 0, 0, 0], compatible.join(''));
    expect(mimeOf(ftyp('isom', 'isom', 'mp41'))).toBe('video/mp4');
    expect(mimeOf(ftyp('qt  ', 'qt  '))).toBe('video/quicktime');
    expect(mimeOf(ftyp('M4A ', 'M4A ', 'mp42'))).toBe('audio/mp4');
    expect(mimeOf(ftyp('heic', 'mif1', 'heic'))).toBe('image/heic');
    expect(mimeOf(ftyp('mif1', 'mif1', 'heic'))).toBe('image/heic');
    expect(mimeOf(ftyp('mif1', 'mif1'))).toBe('image/heif');
    expect(mimeOf(ftyp('avif', 'avif', 'mif1'))).toBe('image/avif');
    expect(mimeOf(ftyp('mif1', 'avif'))).toBe('image/avif');
  });

  it('tells ZIP from EPUB', () => {
    expect(mimeOf(bytes('PK', [3, 4], new Array(26).fill(0)))).toBe('application/zip');
    expect(mimeOf(bytes('PK', [3, 4], new Array(26).fill(0), 'mimetypeapplication/epub+zip'))).toBe('application/epub+zip');
    expect(mimeOf(bytes('PK', [5, 6], new Array(18).fill(0)))).toBe('application/zip');
  });

  it('finds tar by its header at offset 257', () => {
    const header = new Uint8Array(512);
    header.set(bytes('ustar'), 257);
    expect(mimeOf(header)).toBe('application/x-tar');
  });

  it('finds SVG after a declaration, comments and a doctype', () => {
    expect(mimeOf(bytes('<svg xmlns="http://www.w3.org/2000/svg">'))).toBe('image/svg+xml');
    expect(mimeOf(bytes('<?xml version="1.0"?>\n<!-- made by hand -->\n<!DOCTYPE svg>\n<svg>'))).toBe('image/svg+xml');
    expect(mimeOf(bytes([0xef, 0xbb, 0xbf], '  <svg viewBox="0 0 1 1">'))).toBe('image/svg+xml');
    expect(mimeOf(bytes('<?xml version="1.0"?><root/>'))).toBeNull();
    expect(mimeOf(bytes('<svgx>'))).toBeNull();
  });

  it('returns null for unknown or too short data', () => {
    expect(mimeOf(bytes('hello, world'))).toBeNull();
    expect(mimeOf(new Uint8Array(0))).toBeNull();
    expect(mimeOf(bytes([0x89], 'PN'))).toBeNull();
    expect(mimeOf(bytes([0xff, 0xf3, 0xf0]))).toBeNull(); // bad bitrate index
    expect(mimeOf(bytes('BM', [1, 2]))).toBeNull();
  });
});

describe('typeFromName', () => {
  it('maps extensions case-insensitively', () => {
    expect(typeFromName('notes.TXT')?.mime).toBe('text/plain');
    expect(typeFromName('photo.jpeg')?.extension).toBe('jpg');
    expect(typeFromName('archive.tar.gz')?.mime).toBe('application/gzip');
    expect(typeFromName('report.docx')?.name).toBe('Word document');
    expect(typeFromName('image.png')?.mime).toBe('image/png');
  });

  it('returns null without a known extension', () => {
    expect(typeFromName('README')).toBeNull();
    expect(typeFromName('file.')).toBeNull();
    expect(typeFromName('file.unknownext')).toBeNull();
  });
});

describe('typeFromMime', () => {
  it('finds known types and ignores parameters', () => {
    expect(typeFromMime('image/png')?.extension).toBe('png');
    expect(typeFromMime('Text/Plain; charset=utf-8')?.extension).toBe('txt');
    expect(typeFromMime('application/x-unknown')).toBeNull();
    expect(typeFromMime('video/x-matroska')?.extension).toBe('mkv');
    expect(typeFromMime('audio/aiff')?.extension).toBe('aiff');
    expect(typeFromMime('image/x-icon')?.extension).toBe('ico');
    expect(typeFromMime('')).toBeNull();
  });
});

describe('detectFileType', () => {
  const png = bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a]);

  it('prefers the content over the name', () => {
    expect(detectFileType(png, 'picture.jpg')).toMatchObject({ mime: 'image/png', source: 'content' });
  });

  it('falls back to the name, then to binary data', () => {
    expect(detectFileType(bytes('{"a":1}'), 'data.json')).toMatchObject({ mime: 'application/json', source: 'extension' });
    expect(detectFileType(bytes('plain'))).toMatchObject({ mime: 'application/octet-stream', extension: 'bin', source: 'unknown' });
  });

  it('keeps the specific type of ZIP-based formats from the name', () => {
    const zip = bytes('PK', [3, 4], new Array(26).fill(0));
    expect(detectFileType(zip, 'report.docx')).toMatchObject({ name: 'Word document', source: 'extension' });
    expect(detectFileType(zip, 'archive.zip')).toMatchObject({ mime: 'application/zip', source: 'content' });
    expect(detectFileType(zip, 'notes.txt')).toMatchObject({ mime: 'application/zip', source: 'content' });
  });
});

describe('isPreviewableImage', () => {
  it('accepts bitmap images only', () => {
    expect(isPreviewableImage('image/png')).toBe(true);
    expect(isPreviewableImage('image/svg+xml')).toBe(false);
    expect(isPreviewableImage('application/pdf')).toBe(false);
  });
});
