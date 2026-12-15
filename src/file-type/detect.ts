/** A file type: its MIME type, a short name and the usual file name extension (without the point). */
export type FileType = {
  mime: string;
  name: string;
  extension: string;
};

/** How a type was found: from the file's first bytes, from its name, or not at all. */
export type DetectedType = FileType & { source: 'content' | 'extension' | 'unknown' };

/** Bytes to pass to `detectFileType`: enough for every signature it knows (the tar one is at 257). */
export const HEADER_LENGTH = 512;

const UNKNOWN: FileType = { mime: 'application/octet-stream', name: 'Binary data', extension: 'bin' };

const type = (mime: string, name: string, extension: string): FileType => ({ mime, name, extension });

const PNG = type('image/png', 'PNG image', 'png');
const JPEG = type('image/jpeg', 'JPEG image', 'jpg');
const GIF = type('image/gif', 'GIF image', 'gif');
const WEBP = type('image/webp', 'WebP image', 'webp');
const BMP = type('image/bmp', 'BMP image', 'bmp');
const ICO = type('image/vnd.microsoft.icon', 'Windows icon', 'ico');
const TIFF = type('image/tiff', 'TIFF image', 'tiff');
const HEIC = type('image/heic', 'HEIC image', 'heic');
const HEIF = type('image/heif', 'HEIF image', 'heif');
const AVIF = type('image/avif', 'AVIF image', 'avif');
const JXL = type('image/jxl', 'JPEG XL image', 'jxl');
const PSD = type('image/vnd.adobe.photoshop', 'Photoshop document', 'psd');
const SVG = type('image/svg+xml', 'SVG image', 'svg');
const PDF = type('application/pdf', 'PDF document', 'pdf');
const POSTSCRIPT = type('application/postscript', 'PostScript document', 'ps');
const RTF = type('application/rtf', 'RTF document', 'rtf');
const ZIP = type('application/zip', 'ZIP archive', 'zip');
const EPUB = type('application/epub+zip', 'EPUB book', 'epub');
const GZIP = type('application/gzip', 'Gzip archive', 'gz');
const BZIP2 = type('application/x-bzip2', 'Bzip2 archive', 'bz2');
const XZ = type('application/x-xz', 'XZ archive', 'xz');
const ZSTD = type('application/zstd', 'Zstandard archive', 'zst');
const SEVEN_ZIP = type('application/x-7z-compressed', '7-Zip archive', '7z');
const RAR = type('application/vnd.rar', 'RAR archive', 'rar');
const TAR = type('application/x-tar', 'Tar archive', 'tar');
const SQLITE = type('application/vnd.sqlite3', 'SQLite database', 'sqlite');
const WASM = type('application/wasm', 'WebAssembly module', 'wasm');
const ELF = type('application/x-elf', 'ELF executable', 'elf');
const MACH_O = type('application/x-mach-binary', 'Mach-O executable', 'macho');
const EXE = type('application/vnd.microsoft.portable-executable', 'Windows executable', 'exe');
const MP3 = type('audio/mpeg', 'MP3 audio', 'mp3');
const FLAC = type('audio/flac', 'FLAC audio', 'flac');
const OGG = type('audio/ogg', 'Ogg audio', 'ogg');
const WAV = type('audio/wav', 'WAV audio', 'wav');
const AIFF = type('audio/x-aiff', 'AIFF audio', 'aiff');
const MIDI = type('audio/midi', 'MIDI file', 'mid');
const M4A = type('audio/mp4', 'MPEG-4 audio', 'm4a');
const MP4 = type('video/mp4', 'MPEG-4 video', 'mp4');
const MOV = type('video/quicktime', 'QuickTime video', 'mov');
const AVI = type('video/x-msvideo', 'AVI video', 'avi');
const WEBM = type('video/webm', 'WebM video', 'webm');
const MKV = type('video/matroska', 'Matroska video', 'mkv');
const WOFF = type('font/woff', 'WOFF font', 'woff');
const WOFF2 = type('font/woff2', 'WOFF2 font', 'woff2');
const TTF = type('font/ttf', 'TrueType font', 'ttf');
const OTF = type('font/otf', 'OpenType font', 'otf');

/** Types found by name only: formats that are plain text or have no reliable signature. */
const BY_EXTENSION: Record<string, FileType> = {
  txt: type('text/plain', 'Plain text', 'txt'),
  text: type('text/plain', 'Plain text', 'txt'),
  log: type('text/plain', 'Plain text', 'log'),
  md: type('text/markdown', 'Markdown', 'md'),
  markdown: type('text/markdown', 'Markdown', 'md'),
  csv: type('text/csv', 'CSV table', 'csv'),
  tsv: type('text/tab-separated-values', 'TSV table', 'tsv'),
  html: type('text/html', 'HTML document', 'html'),
  htm: type('text/html', 'HTML document', 'html'),
  css: type('text/css', 'CSS stylesheet', 'css'),
  js: type('text/javascript', 'JavaScript', 'js'),
  mjs: type('text/javascript', 'JavaScript', 'mjs'),
  json: type('application/json', 'JSON', 'json'),
  xml: type('application/xml', 'XML document', 'xml'),
  yaml: type('application/yaml', 'YAML', 'yaml'),
  yml: type('application/yaml', 'YAML', 'yml'),
  toml: type('application/toml', 'TOML', 'toml'),
  ics: type('text/calendar', 'Calendar', 'ics'),
  vcf: type('text/vcard', 'Contact card', 'vcf'),
  pem: type('application/x-x509-ca-cert', 'PEM file', 'pem'),
  crt: type('application/x-x509-ca-cert', 'Certificate', 'crt'),
  cer: type('application/pkix-cert', 'Certificate', 'cer'),
  der: type('application/x-x509-ca-cert', 'Certificate', 'der'),
  docx: type('application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word document', 'docx'),
  xlsx: type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel workbook', 'xlsx'),
  pptx: type('application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PowerPoint presentation', 'pptx'),
  odt: type('application/vnd.oasis.opendocument.text', 'OpenDocument text', 'odt'),
  ods: type('application/vnd.oasis.opendocument.spreadsheet', 'OpenDocument spreadsheet', 'ods'),
  odp: type('application/vnd.oasis.opendocument.presentation', 'OpenDocument presentation', 'odp'),
  pages: type('application/vnd.apple.pages', 'Pages document', 'pages'),
  numbers: type('application/vnd.apple.numbers', 'Numbers spreadsheet', 'numbers'),
  key: type('application/vnd.apple.keynote', 'Keynote presentation', 'key'),
  jar: type('application/java-archive', 'Java archive', 'jar'),
  apk: type('application/vnd.android.package-archive', 'Android package', 'apk'),
  ipa: type('application/octet-stream', 'iOS app', 'ipa'),
  doc: type('application/msword', 'Word document', 'doc'),
  xls: type('application/vnd.ms-excel', 'Excel workbook', 'xls'),
  ppt: type('application/vnd.ms-powerpoint', 'PowerPoint presentation', 'ppt'),
  jpeg: JPEG,
  jpe: JPEG,
  tif: TIFF,
  heics: type('image/heic-sequence', 'HEIC image sequence', 'heics'),
  mpeg: type('video/mpeg', 'MPEG video', 'mpeg'),
  m4v: type('video/x-m4v', 'MPEG-4 video', 'm4v'),
  aac: type('audio/aac', 'AAC audio', 'aac'),
  opus: type('audio/ogg', 'Opus audio', 'opus'),
  midi: MIDI,
  aif: AIFF,
  gz: GZIP,
  tgz: GZIP,
  db: SQLITE,
  sqlite3: SQLITE,
  dll: EXE,
};

// Every signature type is also known by its own extension.
for (const known of [
  PNG, JPEG, GIF, WEBP, BMP, ICO, TIFF, HEIC, HEIF, AVIF, JXL, PSD, SVG, PDF, POSTSCRIPT, RTF, ZIP, EPUB, GZIP, BZIP2, XZ,
  ZSTD, SEVEN_ZIP, RAR, TAR, SQLITE, WASM, MP3, FLAC, OGG, WAV, AIFF, MIDI, M4A, MP4, MOV, AVI, WEBM, MKV, WOFF, WOFF2,
  TTF, OTF, EXE,
]) {
  BY_EXTENSION[known.extension] ??= known;
}

/** True when `bytes` holds `signature` at `offset`. Numbers are bytes; a string is compared as ASCII. */
function has(bytes: Uint8Array, signature: string | readonly number[], offset = 0): boolean {
  if (offset + signature.length > bytes.length) return false;
  for (let index = 0; index < signature.length; index++) {
    const expected = typeof signature === 'string' ? signature.charCodeAt(index) : signature[index];
    if (bytes[offset + index] !== expected) return false;
  }
  return true;
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, Math.min(end, bytes.length)));
}

/** ISO base media files (MP4, QuickTime, HEIC, AVIF) name their kind in the `ftyp` box's brands. */
function isoMediaType(bytes: Uint8Array): FileType | null {
  if (!has(bytes, 'ftyp', 4)) return null;
  const boxSize = Math.min(((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0, bytes.length, 64);
  const brands = [ascii(bytes, 8, 12)];
  for (let offset = 16; offset + 4 <= boxSize; offset += 4) brands.push(ascii(bytes, offset, offset + 4));
  const major = brands[0];
  if (major === 'avif' || major === 'avis') return AVIF;
  if (['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx'].includes(major)) return HEIC;
  if (major === 'mif1' || major === 'msf1') return brands.includes('avif') ? AVIF : brands.includes('heic') ? HEIC : HEIF;
  if (major === 'qt  ') return MOV;
  if (major === 'M4A ' || major === 'M4B ' || major === 'M4P ') return M4A;
  if (brands.includes('avif')) return AVIF;
  return MP4;
}

/** An SVG may start with a byte order mark, an XML declaration, comments or a doctype before `<svg`. */
function isSvg(bytes: Uint8Array): boolean {
  const start = has(bytes, [0xef, 0xbb, 0xbf]) ? 3 : 0;
  const text = ascii(bytes, start, HEADER_LENGTH).trimStart();
  if (!text.startsWith('<')) return false;
  return /^(?:<\?xml[^>]*>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(text);
}

/** MP3 frames start with 11 set sync bits; layer III in MPEG 1, 2 or 2.5. */
function isMp3Frame(bytes: Uint8Array): boolean {
  if (bytes.length < 3 || bytes[0] !== 0xff || (bytes[1] & 0xe0) !== 0xe0) return false;
  const version = (bytes[1] >> 3) & 3;
  const layer = (bytes[1] >> 1) & 3;
  const bitrate = bytes[2] >> 4;
  return version !== 1 && layer === 1 && bitrate !== 0 && bitrate !== 15;
}

/** The type named by a file's first bytes, or null for none known. Pass at least `HEADER_LENGTH` bytes when there are. */
export function typeFromContent(bytes: Uint8Array): FileType | null {
  if (has(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return PNG;
  if (has(bytes, [0xff, 0xd8, 0xff])) return JPEG;
  if (has(bytes, 'GIF87a') || has(bytes, 'GIF89a')) return GIF;
  if (has(bytes, 'RIFF')) {
    if (has(bytes, 'WEBP', 8)) return WEBP;
    if (has(bytes, 'WAVE', 8)) return WAV;
    if (has(bytes, 'AVI ', 8)) return AVI;
  }
  if (has(bytes, 'FORM') && (has(bytes, 'AIFF', 8) || has(bytes, 'AIFC', 8))) return AIFF;
  if (has(bytes, '%PDF-')) return PDF;
  const iso = isoMediaType(bytes);
  if (iso) return iso;
  if (has(bytes, 'PK') && (has(bytes, [3, 4], 2) || has(bytes, [5, 6], 2) || has(bytes, [7, 8], 2))) {
    // EPUB (and OpenDocument) store an uncompressed "mimetype" entry first, at offset 30.
    if (has(bytes, 'mimetypeapplication/epub+zip', 30)) return EPUB;
    return ZIP;
  }
  if (has(bytes, [0x1f, 0x8b])) return GZIP;
  if (has(bytes, 'BZh') && bytes[3] >= 0x31 && bytes[3] <= 0x39) return BZIP2;
  if (has(bytes, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return XZ;
  if (has(bytes, [0x28, 0xb5, 0x2f, 0xfd])) return ZSTD;
  if (has(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return SEVEN_ZIP;
  if (has(bytes, 'Rar!\x1a\x07')) return RAR;
  if (has(bytes, 'ustar', 257)) return TAR;
  if (has(bytes, 'SQLite format 3\0')) return SQLITE;
  if (has(bytes, '\0asm')) return WASM;
  if (has(bytes, '\x7fELF')) return ELF;
  if (
    has(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    has(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    has(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    has(bytes, [0xfe, 0xed, 0xfa, 0xce])
  ) {
    return MACH_O;
  }
  if (has(bytes, 'MZ')) return EXE;
  if (has(bytes, 'BM') && bytes.length >= 14 && has(bytes, [0, 0, 0, 0], 6)) return BMP;
  if (has(bytes, [0, 0, 1, 0]) && bytes.length >= 6 && bytes[4] + bytes[5] > 0) return ICO;
  if (has(bytes, 'II*\0') || has(bytes, 'MM\0*')) return TIFF;
  if (has(bytes, [0xff, 0x0a]) || has(bytes, [0, 0, 0, 0x0c, 0x4a, 0x58, 0x4c, 0x20, 0x0d, 0x0a, 0x87, 0x0a])) return JXL;
  if (has(bytes, '8BPS')) return PSD;
  if (has(bytes, 'ID3') || isMp3Frame(bytes)) return MP3;
  if (has(bytes, 'fLaC')) return FLAC;
  if (has(bytes, 'OggS')) return OGG;
  if (has(bytes, 'MThd')) return MIDI;
  if (has(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return ascii(bytes, 0, 64).includes('webm') ? WEBM : MKV;
  }
  if (has(bytes, 'wOFF')) return WOFF;
  if (has(bytes, 'wOF2')) return WOFF2;
  if (has(bytes, [0, 1, 0, 0, 0])) return TTF;
  if (has(bytes, 'OTTO')) return OTF;
  if (has(bytes, '%!PS')) return POSTSCRIPT;
  if (has(bytes, '{\\rtf')) return RTF;
  if (isSvg(bytes)) return SVG;
  return null;
}

/** The type for a file name's extension, or null for none known. */
export function typeFromName(name: string): FileType | null {
  const point = name.lastIndexOf('.');
  if (point < 0 || point === name.length - 1) return null;
  return BY_EXTENSION[name.slice(point + 1).toLowerCase()] ?? null;
}

/**
 * Finds a file's type from its first bytes, or failing that from its name's extension. A known signature wins over the
 * name, except that a ZIP file keeps the more specific type its name gives (a .docx file is a ZIP archive).
 */
export function detectFileType(header: Uint8Array, name?: string): DetectedType {
  const fromContent = typeFromContent(header);
  const fromName = name ? typeFromName(name) : null;
  if (fromContent && fromContent !== ZIP) return { ...fromContent, source: 'content' };
  if (fromContent === ZIP && fromName && fromName.mime !== ZIP.mime && /zip|openxml|opendocument|apple|java|android/.test(fromName.mime)) {
    return { ...fromName, source: 'extension' };
  }
  if (fromContent) return { ...fromContent, source: 'content' };
  if (fromName) return { ...fromName, source: 'extension' };
  return { ...UNKNOWN, source: 'unknown' };
}

/** True for types an `Image` can show. */
export function isPreviewableImage(mime: string): boolean {
  return ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/heic', 'image/heif', 'image/tiff'].includes(mime);
}

/** Other names in common use for types above, which the MIME types tool's table lists as their usual names. */
const MIME_ALIASES: Record<string, string> = {
  'audio/aiff': 'audio/x-aiff',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'image/x-icon': 'image/vnd.microsoft.icon',
  'video/x-matroska': 'video/matroska',
  'application/x-pem-file': 'application/x-x509-ca-cert',
};

/** The type for a MIME type, such as one declared in a data URI, or null for none known. Parameters are ignored. */
export function typeFromMime(mime: string): FileType | null {
  const given = mime.split(';')[0].trim().toLowerCase();
  const bare = MIME_ALIASES[given] ?? given;
  if (bare === '') return null;
  for (const known of Object.values(BY_EXTENSION)) {
    if (known.mime === bare) return known;
  }
  return null;
}

/** Every extension `typeFromName` knows, lowercase and without the point. */
export function knownExtensions(): string[] {
  return Object.keys(BY_EXTENSION);
}
