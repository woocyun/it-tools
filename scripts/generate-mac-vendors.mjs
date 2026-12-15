// Writes src/tools/mac-address-lookup/vendor-table.ts from the IEEE's public registries of MAC address blocks.
//
// Usage:
//   node scripts/generate-mac-vendors.mjs [YYYY-MM-DD]
//
// It downloads the MA-L (OUI), MA-M and MA-S registries as CSV and keeps each assignment's prefix and organization
// name; the postal addresses are left out to keep the table small. The date is the day of the download, recorded in
// the generated file and shown in the app; it defaults to today. To work from files already downloaded, pass
// --dir <folder> holding oui.csv, mam.csv and oui36.csv. This script is not imported by the app, so it is not part
// of the bundle.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '../src/tools/mac-address-lookup/vendor-table.ts');
const LINE_WIDTH = 100;

/** The three registries. `digits` is the length of an assignment in hex digits. */
const REGISTRIES = [
  { id: 'MA-L', name: 'MA_L', file: 'oui.csv', url: 'https://standards-oui.ieee.org/oui/oui.csv', digits: 6 },
  { id: 'MA-M', name: 'MA_M', file: 'mam.csv', url: 'https://standards-oui.ieee.org/oui28/mam.csv', digits: 7 },
  { id: 'MA-S', name: 'MA_S', file: 'oui36.csv', url: 'https://standards-oui.ieee.org/oui36/oui36.csv', digits: 9 },
];

/** Name indexes are written as this many base-36 digits. */
const INDEX_DIGITS = 3;

const args = process.argv.slice(2);
let dir;
let date = new Date().toISOString().slice(0, 10);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') dir = args[++i];
  else if (/^\d{4}-\d{2}-\d{2}$/.test(args[i])) date = args[i];
  else {
    console.error('Usage: node scripts/generate-mac-vendors.mjs [--dir <folder>] [YYYY-MM-DD]');
    process.exit(1);
  }
}

async function readRegistry(registry) {
  if (dir) return readFileSync(join(dir, registry.file), 'utf8');
  const response = await fetch(registry.url);
  if (!response.ok) throw new Error(`${registry.url}: HTTP ${response.status}`);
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
      rows.push(row);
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

/** Collapses runs of white space, including no-break and en spaces, and trims. */
function cleanName(name) {
  return name.replace(/[\s\u200B]+/gu, ' ').trim();
}

/** Writes text as the inside of a single-quoted literal, with everything outside printable ASCII escaped. */
function literal(text) {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0);
    if (char === '\\' || char === "'") out += `\\${char}`;
    else if (char === '\n') out += '\\n';
    else if (char === '\t') out += '\\t';
    else if (code < 0x20 || code > 0x7e) {
      if (code > 0xffff) throw new Error(`Unexpected astral character in ${JSON.stringify(text)}`);
      out += `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`;
    } else out += char;
  }
  return out;
}

/** Packs pieces, already escaped, into string literals no wider than LINE_WIDTH. Joined with '' they give the text. */
function lines(pieces) {
  const result = [];
  let current = '';
  for (const piece of pieces) {
    if (current !== '' && current.length + piece.length > LINE_WIDTH) {
      result.push(current);
      current = '';
    }
    current += piece;
  }
  if (current !== '') result.push(current);
  return result.map((line) => `  '${line}',`).join('\n');
}

// Assignment -> organization names, per registry.
const assignments = [];
let rawBytes = 0;
for (const registry of REGISTRIES) {
  const text = await readRegistry(registry);
  rawBytes += Buffer.byteLength(text);
  const [header, ...rows] = parseCsv(text);
  if (header.join(',') !== 'Registry,Assignment,Organization Name,Organization Address') {
    throw new Error(`${registry.file}: unexpected header ${header.join(',')}`);
  }
  const byPrefix = new Map();
  for (const [id, assignment, organization] of rows) {
    if (id !== registry.id) throw new Error(`${registry.file}: row of registry ${id}`);
    if (!new RegExp(`^[0-9A-F]{${registry.digits}}$`).test(assignment)) {
      throw new Error(`${registry.file}: unexpected assignment ${assignment}`);
    }
    const name = cleanName(organization);
    if (name === '' || name.includes('\t')) throw new Error(`${registry.file}: unexpected name for ${assignment}`);
    // A few early OUIs are listed more than once, for different organizations; keep them all.
    const names = byPrefix.get(assignment) ?? [];
    if (!names.includes(name)) names.push(name);
    byPrefix.set(assignment, names);
  }
  assignments.push({ registry, rows: rows.length, byPrefix });
}

// Deduplicated names, the most used first. Several organizations for one prefix are joined with a tab.
const uses = new Map();
for (const { byPrefix } of assignments) {
  for (const names of byPrefix.values()) {
    const key = names.join('\t');
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
}
const names = [...uses.keys()].sort((a, b) => uses.get(b) - uses.get(a) || (a < b ? -1 : a > b ? 1 : 0));
if (names.length > 36 ** INDEX_DIGITS) throw new Error(`${names.length} names do not fit in ${INDEX_DIGITS} digits`);
const indexOf = new Map(names.map((name, index) => [name, index]));

const sections = assignments.map(({ registry, rows, byPrefix }) => {
  const records = [...byPrefix.keys()]
    .sort()
    .map((prefix) => prefix + indexOf.get(byPrefix.get(prefix).join('\t')).toString(36).toUpperCase().padStart(INDEX_DIGITS, '0'));
  return `/**
 * The ${registry.id} registry (${registry.digits * 4}-bit assignments): ${byPrefix.size.toLocaleString('en-US')} records of ${registry.digits + INDEX_DIGITS} characters, from ${rows.toLocaleString('en-US')} rows of
 * ${registry.url}. Each record is the assignment in ${registry.digits} uppercase hex digits, then the index of its
 * organization in NAMES in ${INDEX_DIGITS} base-36 digits. Records are sorted by assignment; join the strings with ''.
 */
export const ${registry.name}: readonly string[] = [
${lines(records)}
];
`;
});

const output = `// Generated by scripts/generate-mac-vendors.mjs. Do not edit by hand.
//
// Source: the IEEE Registration Authority's public listings of MAC address block assignments, downloaded on
// ${date}. Only each assignment and its organization's name are kept; postal addresses are left out.

/** The day the registries were downloaded. */
export const VENDOR_DATA_DATE: string = '${date}';

/**
 * The ${names.length.toLocaleString('en-US')} distinct organization names, the most used first, each followed by '\\n'; join the strings with ''.
 * A name holding a tab lists several organizations that the registry gives for the same assignment.
 */
export const NAMES: readonly string[] = [
${lines(names.map((name) => `${literal(name)}\\n`))}
];

${sections.join('\n')}`;

writeFileSync(OUTPUT, output);
console.log(
  `Read ${rawBytes.toLocaleString('en-US')} bytes of CSV; wrote ${names.length} names and ` +
    `${assignments.map(({ registry, byPrefix }) => `${byPrefix.size} ${registry.id}`).join(', ')} ` +
    `(${Buffer.byteLength(output).toLocaleString('en-US')} bytes) to ${OUTPUT}`,
);
