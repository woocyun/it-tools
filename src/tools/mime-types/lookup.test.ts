import { knownExtensions, typeFromName } from '@/file-type/detect';

import { COMMON_TYPES, DESCRIPTIONS } from './descriptions';
import {
  buildMediaTypeTable,
  commonTypes,
  extensionList,
  mediaTypeTable,
  readExtension,
  readType,
  searchMediaTypes,
  statusText,
  typeForExtension,
  type MediaTypeData,
} from './lookup';

const table = mediaTypeTable();
const types = (query: string) => searchMediaTypes(table, query).matches.map((match) => match.type);

describe('the generated table', () => {
  it('holds the registered types and the common unregistered ones', () => {
    expect(table.types.size).toBeGreaterThan(2500);
    expect(table.types.get('image/webp')).toMatchObject({ status: 'registered', extensions: ['webp'] });
    expect(table.types.get('application/x-7z-compressed')).toMatchObject({ status: 'unregistered', extensions: ['7z'] });
    expect(table.types.get('application/javascript')).toMatchObject({ status: 'deprecated', replacement: 'text/javascript' });
    expect(table.types.get('font/collection')?.status).toBe('registered');
    expect(table.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(table.ianaUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('lists the usual extension first', () => {
    expect(table.types.get('image/jpeg')?.extensions[0]).toBe('jpg');
    expect(table.types.get('text/html')?.extensions.slice(0, 2)).toEqual(['html', 'htm']);
  });

  it('has a description only for types it holds', () => {
    for (const type of Object.keys(DESCRIPTIONS)) expect(table.types.has(type)).toBe(true);
    expect(table.types.get('text/css')?.description).toBe('CSS stylesheet');
  });

  it('builds from minimal data', () => {
    const data: MediaTypeData = {
      TYPES: { text: ['plain r txt\n', 'x-a u a\n'], image: ['x-old d>image/new a\nnew r\n'] },
      SHARED_EXTENSIONS: ['a image/x-old text/x-a\n'],
      MEDIA_TYPE_DATA_DATE: '2000-01-01',
      IANA_UPDATED: '1999-12-31',
      MIME_DB_COMMIT: '0000000',
    };
    const small = buildMediaTypeTable(data);
    expect(small.types.get('image/x-old')).toEqual({ type: 'image/x-old', status: 'deprecated', replacement: 'image/new', extensions: ['a'] });
    expect(small.types.get('image/new')?.extensions).toEqual([]);
    expect(small.byExtension.get('a')?.map((entry) => entry.type)).toEqual(['image/x-old', 'text/x-a']);
  });
});

describe('searching by extension', () => {
  it('ignores case and a leading point or file name', () => {
    for (const query of ['webp', '.webp', 'WEBP', ' .WebP ', 'photo.webp', '*.webp']) {
      expect(types(query)[0]).toBe('image/webp');
    }
    expect(searchMediaTypes(table, '.WEBP').query).toEqual({ kind: 'extension', extension: 'webp' });
  });

  it('lists every type of an extension, the usual one first', () => {
    const result = searchMediaTypes(table, 'mp4');
    expect(result.matches.slice(0, 2).map((match) => [match.type, match.kind, match.usual])).toEqual([
      ['video/mp4', 'extension', true],
      ['application/mp4', 'extension', false],
    ]);
    expect(types('.js').slice(0, 2)).toEqual(['text/javascript', 'application/javascript']);
    expect(types('xml').slice(0, 2)).toEqual(['application/xml', 'text/xml']);
    expect(types('wav').slice(0, 3)).toEqual(['audio/wav', 'audio/wave', 'audio/x-wav']);
    expect(types('exe')[0]).toBe('application/vnd.microsoft.portable-executable');
    expect(types('exe')).toContain('application/octet-stream');
  });

  it('puts the registered type before unregistered and retired ones', () => {
    expect(types('yaml').slice(0, 2)).toEqual(['application/yaml', 'text/yaml']);
    expect(types('mkv').slice(0, 2)).toEqual(['video/matroska', 'video/x-matroska']);
    expect(types('ico').slice(0, 2)).toEqual(['image/vnd.microsoft.icon', 'image/x-icon']);
  });

  it('then finds types and extensions that contain the text', () => {
    expect(types('json')[0]).toBe('application/json');
    expect(searchMediaTypes(table, 'json', Infinity).matches.map((match) => match.type)).toContain('application/ld+json');
    expect(types('jpe').slice(0, 1)).toEqual(['image/jpeg']);
    expect(types('woff')).toEqual(expect.arrayContaining(['font/woff', 'font/woff2']));
  });

  it('finds descriptions by their words', () => {
    expect(types('word document')).toContain('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(types('Excel')).toContain('application/vnd.ms-excel');
  });

  it('finds nothing for unknown text', () => {
    expect(searchMediaTypes(table, 'qqqzzz').matches).toEqual([]);
    expect(searchMediaTypes(table, '   ')).toEqual({ query: { kind: 'empty' }, matches: [], more: 0 });
  });
});

describe('searching by media type', () => {
  it('finds a type exactly, ignoring case and parameters', () => {
    const [first] = searchMediaTypes(table, 'Image/WebP').matches;
    expect(first).toMatchObject({ type: 'image/webp', kind: 'type', extensions: ['webp'] });
    expect(types('text/html; charset=utf-8')[0]).toBe('text/html');
  });

  it('finds types that start with a partial type, then those that contain it', () => {
    expect(types('font/')).toEqual(expect.arrayContaining(['font/woff2', 'font/woff', 'font/ttf', 'font/otf', 'font/collection']));
    expect(types('font/').every((type) => type.startsWith('font/'))).toBe(true);
    const json = types('/json');
    expect(json).toContain('application/json');
    expect(searchMediaTypes(table, '+json').more).toBeGreaterThan(50);
  });

  it('limits the results and counts the rest', () => {
    const result = searchMediaTypes(table, 'application/', 10);
    expect(result.matches).toHaveLength(10);
    expect(result.more).toBeGreaterThan(1000);
  });
});

describe('helpers', () => {
  it('reads extensions and types', () => {
    expect(readExtension('Archive.TAR.GZ')).toBe('gz');
    expect(readExtension('.')).toBeNull();
    expect(readExtension('two words')).toBeNull();
    expect(readType(' Text/Plain ;charset=utf-8')).toBe('text/plain');
    expect(typeForExtension(table, 'notes.MD')?.type).toBe('text/markdown');
    expect(typeForExtension(table, 'README')).toBeNull();
  });

  it('describes status and extensions', () => {
    expect(statusText(table.types.get('image/png')!)).toBe('IANA registered');
    expect(statusText(table.types.get('application/javascript')!)).toBe('Deprecated, use text/javascript');
    expect(statusText(table.types.get('application/x-tar')!)).toBe('Not registered, in common use');
    expect(extensionList(table.types.get('image/jpeg')!)).toBe('.jpg .jpeg .jpe');
  });

  it('lists every common type, with a description', () => {
    const groups = commonTypes(table, COMMON_TYPES);
    for (const [index, group] of groups.entries()) {
      expect(group.types).toHaveLength(COMMON_TYPES[index].types.length);
      for (const entry of group.types) expect(entry.description).toBeTruthy();
    }
    const all = groups.flatMap((group) => group.types.map((entry) => entry.type));
    for (const type of ['text/html', 'text/css', 'text/javascript', 'application/json', 'image/png', 'image/jpeg',
      'image/svg+xml', 'application/pdf', 'application/zip', 'video/mp4', 'font/woff2']) {
      expect(all).toContain(type);
    }
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('agreement with the file type detector', () => {
  // Extensions the detector knows that mime-db and IANA do not.
  const notInTable = ['db', 'ipa', 'tgz'];

  it('gives every extension the usual type from the table', () => {
    const disagreements: string[] = [];
    for (const extension of knownExtensions()) {
      const usual = table.byExtension.get(extension)?.[0]?.type;
      if (usual === undefined) {
        if (!notInTable.includes(extension)) disagreements.push(`.${extension}: not in the table`);
        continue;
      }
      if (notInTable.includes(extension)) disagreements.push(`.${extension}: now in the table`);
      const detected = typeFromName(`file.${extension}`)!.mime;
      if (detected !== usual) disagreements.push(`.${extension}: ${detected}, table ${usual}`);
    }
    expect(disagreements).toEqual([]);
  });

  it('uses types the table knows', () => {
    for (const extension of knownExtensions()) {
      const { mime } = typeFromName(`file.${extension}`)!;
      expect([extension, mime, table.types.has(mime)]).toEqual([extension, mime, true]);
    }
  });
});
