// Writes src/tools/emoji-picker/emoji-table.ts from the Unicode Consortium's emoji test data and CLDR annotations.
//
// Usage:
//   node scripts/generate-emoji-table.mjs [--dir <folder>] [YYYY-MM-DD]
//
// Sources, both under the Unicode License v3 (https://www.unicode.org/license.txt):
// - emoji-test.txt of the Emoji version below (https://www.unicode.org/Public/<version>.0/emoji/emoji-test.txt):
//   every fully-qualified emoji, in CLDR order, with its group, subgroup, name and the Emoji version it was added in.
// - CLDR's English annotations (common/annotations/en.xml and common/annotationsDerived/en.xml at the release tag
//   below, https://github.com/unicode-org/cldr): search keywords.
//
// The Emoji version is the newest one iOS on the simulator draws; newer emoji show as empty boxes there. Skin-tone
// variants are not listed one by one: each emoji that takes skin tones records where the tone goes, and the app
// composes the variants. The script checks that the composed variants are exactly those in emoji-test.txt.
//
// The date is the day of the download, recorded in the generated file; it defaults to today. To work from files
// already downloaded, pass --dir <folder> holding emoji-test.txt, annotations-en.xml and annotationsDerived-en.xml.
// This script is not imported by the app, so it is not part of the bundle.

import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '../src/tools/emoji-picker/emoji-table.ts');

/** The newest Emoji version that iOS draws (checked on iOS 27.2). */
const EMOJI_VERSION = '17.0';
/** The newest CLDR release. Its keywords cover every emoji above; those for newer emoji are not used. */
const CLDR_RELEASE = '49';

const EMOJI_URL = `https://www.unicode.org/Public/${EMOJI_VERSION}.0/emoji/emoji-test.txt`;
const CLDR_URL = `https://raw.githubusercontent.com/unicode-org/cldr/release-${CLDR_RELEASE}/common`;

const TONES = [0x1f3fb, 0x1f3fc, 0x1f3fd, 0x1f3fe, 0x1f3ff];
const ZWJ = 0x200d;
const VS16 = 0xfe0f;

const args = process.argv.slice(2);
let dir;
let date = new Date().toISOString().slice(0, 10);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') dir = args[++i];
  else if (/^\d{4}-\d{2}-\d{2}$/.test(args[i])) date = args[i];
  else {
    console.error('Usage: node scripts/generate-emoji-table.mjs [--dir <folder>] [YYYY-MM-DD]');
    process.exit(1);
  }
}

async function read(file, url) {
  if (dir) return readFileSync(join(dir, file), 'utf8');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

const hex = (code) => code.toString(16).toUpperCase();
const key = (codes) => codes.map(hex).join(' ');

// ---- emoji-test.txt ----

const testText = await read('emoji-test.txt', EMOJI_URL);
const fileVersion = testText.match(/^# Version: (\S+)$/m)?.[1];
if (fileVersion !== EMOJI_VERSION) throw new Error(`emoji-test.txt is version ${fileVersion}, expected ${EMOJI_VERSION}`);
const fileDate = testText.match(/^# Date: (\d{4}-\d{2}-\d{2})/m)?.[1];
if (!fileDate) throw new Error('emoji-test.txt: no date');

/** { name, subtotal, bases, subgroups: [{ name, emoji: [] }] } */
const groups = [];
/** Every fully-qualified emoji, in file order: { codes, version, name, group, subgroup } */
const all = [];
let group = null;
let subgroup = null;
for (const line of testText.split('\n')) {
  let match;
  if ((match = line.match(/^# group: (.+)$/))) {
    group = { name: match[1].trim(), subtotal: null, bases: null, subgroups: [] };
    groups.push(group);
  } else if ((match = line.match(/^# subgroup: (.+)$/))) {
    subgroup = { name: match[1].trim(), emoji: [] };
    group.subgroups.push(subgroup);
  } else if ((match = line.match(/^# (.+) subtotal:\s+(\d+)(\s+w\/o modifiers)?\s*$/))) {
    const named = groups.find((g) => g.name === match[1]);
    if (!named) throw new Error(`subtotal for unknown group ${match[1]}`);
    if (match[3]) named.bases = Number(match[2]);
    else named.subtotal = Number(match[2]);
  } else if ((match = line.match(/^([0-9A-F ]+?)\s*;\s*([a-z-]+)\s*#\s*\S+\s+E(\d+\.\d+)\s+(.+)$/))) {
    const [, codesText, status, version, name] = match;
    // The subtotals count every line: components (skin tones and hair styles on their own), and the emoji that are
    // not fully qualified, which are left out here.
    const codes = codesText.split(' ').map((code) => parseInt(code, 16));
    group.lines = (group.lines ?? 0) + 1;
    if (!codes.some((code) => TONES.includes(code))) group.linesWithoutTones = (group.linesWithoutTones ?? 0) + 1;
    if (status !== 'fully-qualified') continue;
    const entry = { codes, version, name: name.trim(), group, subgroup };
    all.push(entry);
  } else if (/^[0-9A-F]/.test(line)) {
    throw new Error(`unexpected line: ${line}`);
  }
}

const statusCount = Number(testText.match(/^# fully-qualified : (\d+)$/m)?.[1]);
if (statusCount !== all.length) throw new Error(`read ${all.length} fully-qualified emoji, the file counts ${statusCount}`);

// ---- skin tones ----

const isTone = (code) => TONES.includes(code);
const hasTone = (entry) => entry.codes.some(isTone);
const byKey = new Map(all.map((entry) => [key(entry.codes), entry]));
const byName = new Map(all.filter((entry) => !hasTone(entry)).map((entry) => [entry.name, entry]));

/** The name with its skin tones removed: "kiss: woman, man, light skin tone" -> "kiss: woman, man". */
function nameWithoutTones(name) {
  const [head, tail] = name.split(': ');
  if (tail === undefined) return name;
  const rest = tail.split(', ').filter((part) => !/^(light|medium-light|medium|medium-dark|dark) skin tone$/.test(part));
  return rest.length > 0 ? `${head}: ${rest.join(', ')}` : head;
}

/** The base emoji a skin-tone variant belongs to. */
function baseOf(variant) {
  const name = nameWithoutTones(variant.name);
  const named = byName.get(name) ?? byName.get(name.replace(/: person, person$/, ''));
  if (named) return named;
  throw new Error(`no base emoji for ${variant.name}`);
}

/**
 * Inserts a tone after each position in `positions`, dropping a VS16 that followed it. `tones` has one tone per
 * position.
 */
function compose(codes, positions, tones) {
  const result = [];
  for (let i = 0; i < codes.length; i++) {
    const at = positions.indexOf(i);
    if (at >= 0) {
      result.push(codes[i], tones[at]);
      if (codes[i + 1] === VS16) i++;
    } else result.push(codes[i]);
  }
  return result;
}

/** The positions in `template` where `variant` carries a tone, or null if it is not the template with tones added. */
function tonePositions(template, variant) {
  const positions = [];
  let j = 0;
  for (let i = 0; i < template.length; i++) {
    if (template[i] !== variant[j]) return null;
    j++;
    if (isTone(variant[j])) {
      positions.push(i);
      j++;
      if (template[i + 1] === VS16) i++;
    }
  }
  return j === variant.length && positions.length > 0 ? positions : null;
}

const variantsOf = new Map();
for (const entry of all) {
  if (!hasTone(entry)) continue;
  const base = baseOf(entry);
  if (!variantsOf.has(base)) variantsOf.set(base, []);
  variantsOf.get(base).push(entry);
}

/** For each base with tones: { positions, mixed?: { template, positions } } */
const toneRules = new Map();
let variantCount = 0;
for (const [base, variants] of variantsOf) {
  const tonesOf = (entry) => entry.codes.filter(isTone);
  const uniform = variants.filter((variant) => new Set(tonesOf(variant)).size === 1);
  const mixed = variants.filter((variant) => new Set(tonesOf(variant)).size > 1);
  if (uniform.length !== 5) throw new Error(`${base.name}: ${uniform.length} single-tone variants`);
  const positions = tonePositions(base.codes, uniform[0].codes);
  if (!positions) throw new Error(`${base.name}: ${uniform[0].name} is not the base with a tone`);
  const rule = { positions };
  for (const tone of TONES) {
    const composed = key(compose(base.codes, positions, positions.map(() => tone)));
    if (!uniform.some((variant) => key(variant.codes) === composed)) throw new Error(`${base.name}: no variant ${composed}`);
  }
  if (mixed.length > 0) {
    if (mixed.length !== 20) throw new Error(`${base.name}: ${mixed.length} mixed-tone variants`);
    // The template is the variant with its tones taken out; it may differ from the base (U+1F46B -> woman, ZWJ,
    // handshake, ZWJ, man).
    const template = mixed[0].codes.filter((code) => !isTone(code));
    const mixedPositions = tonePositions(template, mixed[0].codes);
    if (!mixedPositions || mixedPositions.length !== 2) throw new Error(`${base.name}: unexpected mixed variant`);
    for (const first of TONES) {
      for (const second of TONES) {
        if (first === second) continue;
        const composed = key(compose(template, mixedPositions, [first, second]));
        if (!mixed.some((variant) => key(variant.codes) === composed)) throw new Error(`${base.name}: no variant ${composed}`);
      }
    }
    rule.mixed = { template, positions: mixedPositions };
  }
  toneRules.set(base, rule);
  variantCount += variants.length;
}

const bases = all.filter((entry) => !hasTone(entry));
if (bases.length + variantCount !== all.length) throw new Error('some variants were not matched to a base');

for (const g of groups) {
  if (g.lines !== g.subtotal) throw new Error(`${g.name}: ${g.lines} lines, subtotal ${g.subtotal}`);
  if (g.linesWithoutTones !== g.bases) throw new Error(`${g.name}: ${g.linesWithoutTones} lines without tones, subtotal ${g.bases}`);
  g.fullyQualified = all.filter((entry) => entry.group === g).length;
  g.fullyQualifiedBases = bases.filter((entry) => entry.group === g).length;
}

// ---- CLDR keywords ----

function unescapeXml(text) {
  return text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[name]);
}

function readAnnotations(xml) {
  const map = new Map();
  for (const match of xml.matchAll(/<annotation cp="([^"]+)">([^<]*)<\/annotation>/g)) {
    map.set(unescapeXml(match[1]), unescapeXml(match[2]).split('|').map((part) => part.trim()));
  }
  return map;
}

const annotationsXml = await read('annotations-en.xml', `${CLDR_URL}/annotations/en.xml`);
const derivedXml = await read('annotationsDerived-en.xml', `${CLDR_URL}/annotationsDerived/en.xml`);
const annotations = readAnnotations(annotationsXml);
const derived = readAnnotations(derivedXml);

let withoutKeywords = 0;
/** Keyword words not already found (as a part of a word) in the name or in a longer keyword word. */
function keywordsFor(entry) {
  const cp = String.fromCodePoint(...entry.codes.filter((code) => code !== VS16));
  const phrases = annotations.get(cp) ?? derived.get(cp);
  if (!phrases) {
    withoutKeywords++;
    return [];
  }
  const name = entry.name.toLowerCase();
  const words = [...new Set(phrases.flatMap((phrase) => phrase.toLowerCase().split(/\s+/)).filter(Boolean))];
  return words
    .filter((word) => !name.includes(word))
    .filter((word, _, list) => !list.some((other) => other !== word && other.includes(word)))
    .sort();
}

// ---- output ----

/** A string literal with single quotes, every non-ASCII or non-printing character written as an escape. */
function literal(text) {
  let out = "'";
  for (const char of text) {
    const code = char.codePointAt(0);
    if (char === "'" || char === '\\') out += `\\${char}`;
    else if (code < 0x20 || code > 0x7e) out += code > 0xffff ? `\\u{${hex(code)}}` : `\\u${hex(code).padStart(4, '0')}`;
    else out += char;
  }
  return `${out}'`;
}

const codesText = (codes) => codes.map(hex).join('.');

function toneText(entry) {
  const rule = toneRules.get(entry);
  if (!rule) return '-';
  let text = rule.positions.join(',');
  if (rule.mixed) {
    const sameTemplate = key(rule.mixed.template) === key(entry.codes);
    text += `/${sameTemplate ? '' : codesText(rule.mixed.template)}@${rule.mixed.positions.join(',')}`;
  }
  return text;
}

function line(entry) {
  if (/[|]/.test(entry.name)) throw new Error(`${entry.name}: unexpected character`);
  const version = entry.version.replace(/\.0$/, '');
  return `${codesText(entry.codes)} ${version} ${toneText(entry)} ${entry.name}|${keywordsFor(entry).join(' ')}`;
}

const outputGroups = groups.filter((g) => bases.some((entry) => entry.group === g));
const body = outputGroups
  .map((g) => {
    const subgroups = g.subgroups
      .map((s) => ({ name: s.name, lines: bases.filter((entry) => entry.subgroup === s).map(line) }))
      .filter((s) => s.lines.length > 0);
    return [
      '  {',
      `    name: ${literal(g.name)},`,
      `    sourceTotal: ${g.fullyQualified},`,
      `    sourceBases: ${g.fullyQualifiedBases},`,
      '    subgroups: [',
      ...subgroups.flatMap((s) => [`      [${literal(s.name)},`, ...s.lines.map((l) => `        ${literal(l)},`), '      ],']),
      '    ],',
      '  },',
    ].join('\n');
  })
  .join('\n');

const withTones = toneRules.size;
const mixedCount = [...toneRules.values()].filter((rule) => rule.mixed).length;
const output = `// Generated by scripts/generate-emoji-table.mjs. Do not edit by hand.
//
// Sources, downloaded on ${date}, both under the Unicode License v3, Copyright (c) 1991-${date.slice(0, 4)} Unicode, Inc.
// (https://www.unicode.org/license.txt):
// - Emoji ${EMOJI_VERSION} emoji-test.txt, dated ${fileDate}: every fully-qualified emoji with its group, subgroup, name
//   and the Emoji version it was added in. ${EMOJI_URL}
// - CLDR ${CLDR_RELEASE} English annotations (common/annotations/en.xml and common/annotationsDerived/en.xml): search
//   keywords. https://github.com/unicode-org/cldr
// ${all.length.toLocaleString('en-US')} fully-qualified emoji: ${bases.length.toLocaleString('en-US')} listed here, and ${variantCount.toLocaleString('en-US')} skin-tone variants of ${withTones} of
// them, composed by the app (${mixedCount} of them also take two different tones).

/** The Emoji version of the data, and the date of its emoji-test.txt. */
export const EMOJI_VERSION: string = '${EMOJI_VERSION}';
export const EMOJI_TEST_DATE: string = '${fileDate}';

/** The CLDR release the keywords come from. */
export const CLDR_VERSION: string = '${CLDR_RELEASE}';

/** The day the sources were downloaded. */
export const EMOJI_DATA_DATE: string = '${date}';

/** Every fully-qualified emoji in emoji-test.txt, skin-tone variants included. */
export const FULLY_QUALIFIED_COUNT: number = ${all.length};

/**
 * The groups in CLDR order, each with the subtotals emoji-test.txt gives for it (all emoji, and without skin-tone
 * variants; components such as hair styles are counted there but not listed here, and the Component group is left
 * out), and its subgroups: the subgroup's name followed by one line per emoji without a skin tone:
 *
 *   code.points version tones name|keywords
 *
 * Code points are hex, joined by '.'. The version drops a trailing '.0'. Tones is '-' when the emoji takes no skin
 * tone, else the indexes of the code points a tone follows (a VS16 after one is dropped), such as '0' or '0,4'; the
 * same tone goes at each. '/template@positions' adds the variants with two different tones, placed at the positions
 * in the template, or in the emoji itself when the template is empty. Keywords are space-separated words from CLDR,
 * leaving out words already found in the name or in another keyword.
 */
export const GROUPS: readonly {
  name: string;
  sourceTotal: number;
  sourceBases: number;
  subgroups: readonly (readonly string[])[];
}[] = [
${body}
];
`;

writeFileSync(OUTPUT, output);
console.log(
  `Wrote ${OUTPUT}: ${bases.length} emoji (${all.length} with skin-tone variants) in ${outputGroups.length} groups, ` +
    `${withTones} with tones (${mixedCount} mixed), ${withoutKeywords} without keywords, ${Buffer.byteLength(output)} bytes.`,
);
