// Writes src/tools/mime-types/media-type-table.ts from the IANA Media Types registry and mime-db.
//
// Usage:
//   node scripts/generate-media-types.mjs [--dir <folder>] [YYYY-MM-DD]
//
// Registered types come from the IANA Media Types registry (https://www.iana.org/assignments/media-types/), one CSV
// file per top-level type; IANA dedicates its protocol registries to the public domain under CC0 1.0. File name
// extensions, and the common types that are not registered, come from mime-db (https://github.com/jshttp/mime-db,
// MIT), the data behind most Node.js MIME libraries, itself compiled from the IANA registry, Apache's mime.types and
// nginx's mime.types. The mime-db commit is pinned below. The date is the day of the download, recorded in the
// generated file and shown in the app; it defaults to today. To work from files already downloaded, pass
// --dir <folder> holding application.csv, audio.csv and the other IANA files plus mime-db's db.json. This script is
// not imported by the app, so it is not part of the bundle.

import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '../src/tools/mime-types/media-type-table.ts');
const LINE_WIDTH = 100;

// The latest commit on mime-db's main branch when this was written: newer than its last release (1.54.0), with the
// Matroska and SQLite extensions among others.
const MIME_DB_COMMIT = 'ba120a7f71bc8ab7d5299e88c0049063239029a7';
const MIME_DB_URL = `https://raw.githubusercontent.com/jshttp/mime-db/${MIME_DB_COMMIT}/db.json`;
const IANA_URL = 'https://www.iana.org/assignments/media-types';
const TOP_LEVEL = ['application', 'audio', 'font', 'haptics', 'image', 'message', 'model', 'multipart', 'text', 'video'];

/**
 * Extensions mime-db does not give for a registered type, taken from the type's own registration (its IANA template
 * or the RFC that registers it). Each also keeps any extensions mime-db gives.
 */
const SUPPLEMENTS = {
  'application/yaml': ['yaml', 'yml'], // RFC 9512
  'application/zstd': ['zst'], // RFC 8878
  'audio/flac': ['flac'], // RFC 9639
  'text/vcard': ['vcf'], // RFC 6350
  'application/vnd.microsoft.portable-executable': ['exe', 'dll'], // IANA template
};

/**
 * The usual type for extensions that the rules in `rank` would otherwise give to a less common type. For example,
 * `.mp4` is registered as both application/mp4 and video/mp4; files with it are nearly always video.
 */
const PREFERRED = {
  mp4: 'video/mp4',
  mpg4: 'video/mp4',
  '3gpp': 'video/3gpp',
  mpp: 'application/vnd.ms-project',
  stl: 'model/stl',
  obj: 'model/obj',
  mts: 'video/mp2t',
  xsl: 'application/xslt+xml',
};

const args = process.argv.slice(2);
let dir;
let date = new Date().toISOString().slice(0, 10);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') dir = args[++i];
  else if (/^\d{4}-\d{2}-\d{2}$/.test(args[i])) date = args[i];
  else {
    console.error('Usage: node scripts/generate-media-types.mjs [--dir <folder>] [YYYY-MM-DD]');
    process.exit(1);
  }
}

async function read(file, url) {
  if (dir) return readFileSync(join(dir, file), 'utf8');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

/** Parses RFC 4180 CSV: fields may be quoted, with `""` for a quote, and may then hold commas and line breaks. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const TYPE_PATTERN = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/;
const EXTENSION_PATTERN = /^[a-z0-9][a-z0-9_+-]*$/;

/** type -> { status: 'r' | 'u' | 'd', replacement?, extensions: string[] } */
const types = new Map();

// The IANA registry. A name such as "javascript (OBSOLETED in favor of text/javascript)" or "x-emf - DEPRECATED in
// favor of image/emf" marks a type that is still listed but should no longer be used.
let ianaUpdated = null;
let ianaRows = 0;
for (const top of TOP_LEVEL) {
  const text = await read(`${top}.csv`, `${IANA_URL}/${top}.csv`);
  const [header, ...rows] = parseCsv(text);
  if (header.join(',') !== 'Name,Template,Reference') throw new Error(`${top}.csv: unexpected header ${header.join(',')}`);
  for (const [name, template] of rows) {
    const type = (template || `${top}/${name.split(/\s/)[0]}`).trim().toLowerCase();
    if (!TYPE_PATTERN.test(type) || !type.startsWith(`${top}/`)) throw new Error(`${top}.csv: unexpected type ${type}`);
    const retired = /deprecated|obsolete/i.test(name);
    const replacement = retired ? name.match(/in favou?r of ([a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+)/i)?.[1].toLowerCase() : undefined;
    types.set(type, { status: retired ? 'd' : 'r', replacement, extensions: [] });
    ianaRows++;
  }
}
{
  const xml = await read('media-types.xml', `${IANA_URL}/media-types.xml`).catch(() => null);
  ianaUpdated = xml?.match(/<updated>(\d{4}-\d{2}-\d{2})<\/updated>/)?.[1] ?? null;
}

// mime-db: extensions for registered types, and the common types that are not registered.
const db = JSON.parse(await read('db.json', MIME_DB_URL));
for (const [rawType, entry] of Object.entries(db)) {
  const type = rawType.toLowerCase();
  if (!TYPE_PATTERN.test(type)) throw new Error(`db.json: unexpected type ${type}`);
  const known = types.get(type) ?? { status: 'u', extensions: [] };
  for (const extension of entry.extensions ?? []) {
    if (!EXTENSION_PATTERN.test(extension)) throw new Error(`db.json: unexpected extension ${extension} of ${type}`);
    if (!known.extensions.includes(extension)) known.extensions.push(extension);
  }
  types.set(type, known);
}
for (const [type, extensions] of Object.entries(SUPPLEMENTS)) {
  const known = types.get(type);
  if (!known || known.status !== 'r') throw new Error(`Supplement for ${type}, which is not a registered type`);
  for (const extension of extensions) if (!known.extensions.includes(extension)) known.extensions.push(extension);
}

/**
 * How likely a type is to be the one meant for an extension it shares with others, highest first: anything over
 * application/octet-stream, current types over retired ones, registered ones over the rest, then names without
 * an `x-` prefix.
 */
function rank(type) {
  const { status } = types.get(type);
  const subtype = type.split('/')[1];
  return (
    (type === 'application/octet-stream' ? 0 : 8) +
    (status === 'd' ? 0 : 4) +
    (status === 'r' ? 2 : 0) +
    (subtype.startsWith('x-') ? 0 : 1)
  );
}

// Extension -> types, in the order they are listed, then put in order of preference.
const byExtension = new Map();
for (const [type, { extensions }] of types) {
  for (const extension of extensions) byExtension.set(extension, [...(byExtension.get(extension) ?? []), type]);
}
const shared = [];
for (const [extension, list] of [...byExtension].sort(([a], [b]) => a.localeCompare(b))) {
  if (list.length < 2) continue;
  const ordered = list
    .map((type, index) => ({ type, index }))
    .sort((a, b) => {
      if (PREFERRED[extension] === a.type) return -1;
      if (PREFERRED[extension] === b.type) return 1;
      return rank(b.type) - rank(a.type) || a.index - b.index;
    })
    .map(({ type }) => type);
  shared.push(`${extension} ${ordered.join(' ')}`);
}
for (const [extension, type] of Object.entries(PREFERRED)) {
  if (!byExtension.get(extension)?.includes(type)) throw new Error(`Preferred type ${type} does not list .${extension}`);
}

// Lines of `subtype status extension...`, grouped by top-level type. Status is r (registered), u (not registered),
// d (registered, but deprecated or obsolete) or d>type (likewise, in favour of that type).
const groups = new Map();
for (const [type, { status, replacement, extensions }] of [...types].sort(([a], [b]) => a.localeCompare(b))) {
  const [top, subtype] = type.split('/');
  const fields = [subtype, replacement ? `d>${replacement}` : status, ...extensions];
  groups.set(top, [...(groups.get(top) ?? []), `${fields.join(' ')}\n`]);
}

/** Packs pieces into string literals no wider than LINE_WIDTH. Joined with '' they give the text. */
function lines(pieces, indent) {
  const result = [];
  let current = '';
  for (const piece of pieces.map((text) => text.replaceAll('\n', '\\n'))) {
    if (current !== '' && current.length + piece.length > LINE_WIDTH) {
      result.push(current);
      current = '';
    }
    current += piece;
  }
  if (current !== '') result.push(current);
  return result.map((line) => `${indent}'${line}',`).join('\n');
}

const counts = { r: 0, d: 0, u: 0 };
for (const { status } of types.values()) counts[status]++;
const withExtensions = [...types.values()].filter((type) => type.extensions.length > 0).length;

for (const piece of [...groups.values()].flat()) {
  if (/['\\]/.test(piece) || /[^\x20-\x7e\n]/.test(piece)) throw new Error(`Unexpected character in ${piece}`);
}

const source = `// Generated by scripts/generate-media-types.mjs. Do not edit by hand.
//
// Sources, downloaded on ${date}:
// - The IANA Media Types registry, https://www.iana.org/assignments/media-types/, as last updated on
//   ${ianaUpdated ?? 'an unknown date'}: every registered type. IANA dedicates its protocol registries to the public domain (CC0 1.0).
// - mime-db at commit ${MIME_DB_COMMIT.slice(0, 7)}, https://github.com/jshttp/mime-db, MIT license, Copyright (c) 2014 Jonathan Ong and
//   Douglas Christopher Wilson: file name extensions, and common types that are not registered (from Apache's and
//   nginx's mime.types).
// ${types.size.toLocaleString('en-US')} types: ${counts.r.toLocaleString('en-US')} registered, ${counts.d} registered but deprecated or obsolete, ${counts.u} not registered; ${withExtensions} have extensions.

/** The day the sources were downloaded. */
export const MEDIA_TYPE_DATA_DATE: string = '${date}';

/** When IANA last updated the registry. */
export const IANA_UPDATED: string = '${ianaUpdated ?? ''}';

/** The mime-db commit the extensions come from. */
export const MIME_DB_COMMIT: string = '${MIME_DB_COMMIT.slice(0, 7)}';

/**
 * Per top-level type, lines of \`subtype status extension...\` each ending in '\\n'; join the strings with ''. The
 * status is r (registered), u (not registered), d (registered but deprecated or obsolete) or d>type (likewise, in
 * favour of that type). The first extension is the usual one.
 */
export const TYPES: Readonly<Record<string, readonly string[]>> = {
${[...groups]
  .map(([top, pieces]) => `  ${/^[a-z]+$/.test(top) ? top : `'${top}'`}: [\n${lines(pieces, '    ')}\n  ],`)
  .join('\n')}
};

/**
 * Extensions that more than one type lists, each with its types, the usual one first, as \`extension type type...\`
 * lines each ending in '\\n'; join the strings with ''.
 */
export const SHARED_EXTENSIONS: readonly string[] = [
${lines(
  shared.map((line) => `${line}\n`),
  '  ',
)}
];
`;

writeFileSync(OUTPUT, source);
console.log(
  `Wrote ${OUTPUT}: ${types.size} types (${counts.r} registered, ${counts.d} retired, ${counts.u} not registered; ` +
    `${ianaRows} IANA rows), ${byExtension.size} extensions, ${shared.length} shared, ${Buffer.byteLength(source)} bytes.`,
);
