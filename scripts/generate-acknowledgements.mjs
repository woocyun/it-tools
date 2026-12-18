// Writes src/acknowledgements/acknowledgement-table.ts: the third-party packages and data sets the app ships, each
// with its licence, for the Acknowledgements screen in Settings.
//
// Usage:
//   node scripts/generate-acknowledgements.mjs [--map <bundle.map>]
//
// Packages are found three ways, and their union is listed:
//   - every runtime dependency in package.json;
//   - every package with code in the iOS JavaScript bundle, read from the source map of `expo export` (the script
//     runs the export into a temporary folder; pass --map to reuse the .map file of an earlier export);
//   - every package whose native code Expo links into a release build of the iOS app
//     (`expo-modules-autolinking resolve`).
// Each package's version and licence come from its folder in node_modules, and its licence text from the licence
// file it ships. A package that ships none gets the text named in scripts/licences/extras.json, which also holds the
// data sets bundled with the tools and the credit to IT Tools. Run `npm ci` first, and run this script again after
// adding or upgrading a dependency or regenerating a data set: src/acknowledgements/acknowledgements.test.ts fails
// while the table is behind package.json or node_modules. This script is not imported by the app, so it is not
// part of the bundle.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LICENCES = join(ROOT, 'scripts/licences');
const OUTPUT = join(ROOT, 'src/acknowledgements/acknowledgement-table.ts');
const LICENCE_FILE = /^(licen[cs]e|copying)(-[a-z0-9.]+)?(\.(md|txt))?$/i;

const args = process.argv.slice(2);
let mapPath;
if (args[0] === '--map' && args[1] && args.length === 2) mapPath = args[1];
else if (args.length > 0) {
  console.error('Usage: node scripts/generate-acknowledgements.mjs [--map <bundle.map>]');
  process.exit(1);
}

const extras = JSON.parse(readFileSync(join(LICENCES, 'extras.json'), 'utf8'));
const rootPackage = readJson(join(ROOT, 'package.json'));

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Package folders (relative to ROOT, such as node_modules/react) that the app ships. */
const folders = new Set();

for (const name of Object.keys(rootPackage.dependencies ?? {})) {
  folders.add(join('node_modules', name));
}

// Packages with code in the JavaScript bundle. A source path is the folder of the package that holds the file,
// which may be nested under another package when versions differ.
let exportDir;
if (!mapPath) {
  exportDir = mkdtempSync(join(tmpdir(), 'acknowledgements-'));
  console.error('Exporting the iOS bundle to read its source map…');
  execFileSync('npx', ['expo', 'export', '--platform', 'ios', '--source-maps', '--output-dir', exportDir], {
    cwd: ROOT,
    env: { ...process.env, CI: '1' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const jsDir = join(exportDir, '_expo/static/js/ios');
  const map = readdirSync(jsDir).find((file) => file.endsWith('.map'));
  if (!map) throw new Error(`No source map in ${jsDir}`);
  mapPath = join(jsDir, map);
}
for (const source of readJson(mapPath).sources) {
  const parts = source.split('/');
  const last = parts.lastIndexOf('node_modules');
  if (last < 0) continue;
  const scoped = parts[last + 1].startsWith('@');
  const folder = parts.slice(parts.indexOf('node_modules'), last + (scoped ? 3 : 2)).join('/');
  folders.add(folder);
}
if (exportDir) rmSync(exportDir, { recursive: true, force: true });

// Packages with native code that Expo autolinking adds to the iOS project.
const linked = JSON.parse(
  execFileSync('npx', ['expo-modules-autolinking', 'resolve', '--platform', 'apple', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }),
);
for (const module of linked.modules) {
  // Debug-only modules, such as the development error overlay, are left out of release builds.
  if (module.debugOnly) continue;
  // The app's own modules, in modules/, are part of the app and covered by its licence.
  const local = module.pods?.some((pod) => !relative(join(ROOT, 'modules'), pod.podspecDir).startsWith('..'));
  if (local) continue;
  folders.add(relative(ROOT, module.packagePath ?? join(ROOT, 'node_modules', module.packageName)));
}

/** Licence texts, deduplicated; entries point into this list. */
const texts = [];
function textIndex(text) {
  const clean = text.replace(/\r\n/g, '\n').trim();
  const found = texts.indexOf(clean);
  if (found >= 0) return found;
  texts.push(clean);
  return texts.length - 1;
}

function shippedLicence(folder) {
  const file = readdirSync(join(ROOT, folder)).find((name) => LICENCE_FILE.test(name));
  return file ? readFileSync(join(ROOT, folder, file), 'utf8') : undefined;
}

function fallbackFor(name) {
  const fallbacks = extras.packageFallbacks;
  return fallbacks[name] ?? (name.startsWith('@') ? fallbacks[`${name.split('/')[0]}/*`] : undefined);
}

function licenceName(json) {
  if (typeof json.license === 'string') return json.license;
  if (json.license?.type) return json.license.type;
  if (Array.isArray(json.licenses)) return json.licenses.map((licence) => licence.type).join(' OR ');
  return 'Unknown';
}

function homepage(json) {
  const repository = typeof json.repository === 'string' ? json.repository : json.repository?.url;
  const url = json.homepage ?? repository;
  if (!url) return undefined;
  return url
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/git@github\.com/, 'https://github.com')
    .replace(/^git@github\.com:/, 'https://github.com/')
    .replace(/^github:/, 'https://github.com/')
    .replace(/^(?=[\w.-]+\/[\w.-]+$)/, 'https://github.com/')
    .replace(/\.git$/, '');
}

const packages = new Map();
for (const folder of folders) {
  const json = readJson(join(ROOT, folder, 'package.json'));
  const key = `${json.name}@${json.version}`;
  if (packages.has(key)) continue;
  let text = shippedLicence(folder);
  let note;
  if (!text) {
    const fallback = fallbackFor(json.name);
    if (!fallback) throw new Error(`${key} ships no licence file; add it to packageFallbacks in extras.json`);
    text = fallback.file
      ? readFileSync(join(LICENCES, fallback.file), 'utf8')
      : shippedLicence(join('node_modules', fallback.sameAs));
    note = fallback.note;
  }
  packages.set(key, {
    id: `package:${key}`,
    kind: 'package',
    name: json.name,
    version: json.version,
    licence: licenceName(json),
    url: homepage(json),
    note,
    text: textIndex(text),
  });
}

const packageEntries = [...packages.values()].sort(
  (a, b) => a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en', { numeric: true }),
);

const dataEntries = extras.dataSets.map((data) => {
  const source = readFileSync(join(ROOT, data.version.from), 'utf8');
  const match = source.match(new RegExp(data.version.pattern));
  if (!match) throw new Error(`No version for ${data.name} in ${data.version.from}`);
  return {
    id: data.id,
    kind: 'data',
    name: data.name,
    version: match[1],
    versionLabel: data.version.label,
    licence: data.licence,
    url: data.url,
    usedFor: data.usedFor,
    note: data.note,
    text: data.file ? textIndex(readFileSync(join(LICENCES, data.file), 'utf8')) : null,
  };
});

const creditEntries = extras.credits.map((credit) => ({
  id: credit.id,
  kind: 'credit',
  name: credit.name,
  licence: credit.licence,
  url: credit.url,
  note: credit.note,
  text: null,
}));

const entries = [...creditEntries, ...dataEntries, ...packageEntries];

const output = `// Generated by scripts/generate-acknowledgements.mjs. Do not edit by hand.
//
// The third-party packages in the app (runtime dependencies, packages with code in the iOS bundle and packages
// with native code linked into the app), the data sets bundled with the tools, and the credit to IT Tools.

import type { Acknowledgement } from './types';

/** Licence texts. An entry's \`text\` is an index into this list. */
export const LICENCE_TEXTS: readonly string[] = ${JSON.stringify(texts, null, 2)};

export const ACKNOWLEDGEMENTS: readonly Acknowledgement[] = ${JSON.stringify(entries, null, 2)};
`;

writeFileSync(OUTPUT, output);
console.error(
  `Wrote ${relative(ROOT, OUTPUT)}: ${packageEntries.length} packages, ${dataEntries.length} data sets, ` +
    `${creditEntries.length} credit, ${texts.length} distinct licence texts.`,
);
