// Turns email addresses into a canonical form, so that addresses that reach
// the same inbox compare equal.

import { providerFor, type Provider } from './providers';
import { formatLocal, parseAddress } from './syntax';

export type Options = {
  /** Lowercase the part before the @. */
  lowercaseLocal: boolean;
  /** Remove sub-address tags (`+tag`, or `-tag` at Yahoo) for providers that support them. */
  removeTags: boolean;
  /** Also remove `+tag` at domains not in the provider table. */
  tagsForAllDomains: boolean;
  /** Remove dots before the @ at Gmail. */
  gmailDots: boolean;
  /** Remove `.`, `_` and `-` before the @ at Proton Mail. */
  protonSeparators: boolean;
  /** Write googlemail.com as gmail.com. */
  googlemail: boolean;
  /** Write an internationalized domain in its ASCII (Punycode) form. */
  asciiDomain: boolean;
  /** Keep only the first of addresses that normalize to the same form. */
  dedupe: boolean;
};

export const DEFAULT_OPTIONS: Options = {
  lowercaseLocal: true,
  removeTags: true,
  tagsForAllDomains: false,
  gmailDots: true,
  protonSeparators: true,
  googlemail: true,
  asciiDomain: true,
  dedupe: true,
};

export type Entry =
  | {
      ok: true;
      /** The entry as given, trimmed. */
      input: string;
      /** The display name of a `Name <address>` entry. */
      name?: string;
      normalized: string;
      /** The provider whose rules applied, if the domain is in the table. */
      provider?: string;
      /** What changed, in words. Empty when the address was already in canonical form. */
      changes: string[];
      /** Set when this address normalizes to the same form as an earlier one. */
      duplicateOf?: number;
    }
  | { ok: false; input: string; reason: string };

export type Result = {
  entries: Entry[];
  /** The normalized addresses, de-duplicated if asked, in input order. */
  addresses: string[];
  invalid: number;
  duplicates: number;
};

/**
 * Splits text into entries at line breaks, commas and semicolons, except
 * inside double quotes or angle brackets, so that `"Doe, Jane" <jane@example.com>`
 * stays one entry.
 */
export function splitEntries(text: string): string[] {
  const entries: string[] = [];
  let current = '';
  let quoted = false;
  let angle = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '\\' && i + 1 < text.length && text[i + 1] !== '\n') {
      current += char + text[i + 1];
      i++;
      continue;
    }
    if (char === '\n' || char === '\r') {
      // A line break always ends an entry, so one stray quote spoils one line only.
      entries.push(current);
      current = '';
      quoted = false;
      angle = false;
      continue;
    }
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '<') angle = true;
    else if (!quoted && char === '>') angle = false;
    else if (!quoted && !angle && (char === ',' || char === ';')) {
      entries.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  entries.push(current);
  return entries.map((entry) => entry.trim()).filter((entry) => entry !== '');
}

type Split = { ok: true; name?: string; address: string } | { ok: false; reason: string };

/** Separates `Name <address>` into its name and address. A bare address has no name. */
export function splitNameAddress(entry: string): Split {
  let open = -1;
  let quoted = false;
  for (let i = 0; i < entry.length; i++) {
    const char = entry[i];
    if (quoted && char === '\\') {
      i++;
      continue;
    }
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '<') {
      open = i;
      break;
    }
  }
  if (open === -1) {
    if (!quoted && entry.includes('>')) return { ok: false, reason: 'There is a > with no < before it.' };
    return { ok: true, address: entry };
  }
  const close = entry.indexOf('>', open);
  if (close === -1) return { ok: false, reason: 'The < has no closing >.' };
  if (entry.slice(close + 1).trim() !== '') return { ok: false, reason: 'There is text after the closing >.' };
  let name = entry.slice(0, open).trim();
  if (name.length >= 2 && name.startsWith('"') && name.endsWith('"')) {
    name = name.slice(1, -1).replace(/\\(.)/g, '$1');
  }
  return { ok: true, name: name === '' ? undefined : name, address: entry.slice(open + 1, close).trim() };
}

/** Removes the tag from the first `separator` on, unless nothing would be left before it. */
function removeTag(local: string, separator: string): string {
  const at = local.indexOf(separator);
  return at > 0 ? local.slice(0, at) : local;
}

const CHARACTER_NAMES: Record<string, string> = { '.': 'dots', _: 'underscores', '-': 'hyphens' };

/** Joins words as `a`, `a and b` or `a, b and c`. */
function list(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** Normalizes one address, given without a display name. */
export function normalizeAddress(
  address: string,
  options: Options,
): { ok: true; normalized: string; provider?: Provider; changes: string[] } | { ok: false; reason: string } {
  const parsed = parseAddress(address);
  if (!parsed.ok) return parsed;
  const changes: string[] = [];

  // The domain: always lowercase.
  let domain = parsed.asciiDomain;
  const nonAscii = !/^[\x00-\x7f]*$/.test(parsed.domain);
  if (!options.asciiDomain) {
    domain = nonAscii ? parsed.unicodeDomain : parsed.domain.toLowerCase();
  }
  if (options.asciiDomain && nonAscii) {
    changes.push(parsed.certain ? 'domain in ASCII (Punycode)' : 'domain in ASCII (Punycode), which some systems may map differently');
  } else if (domain !== parsed.domain) {
    changes.push('domain lowercased');
  }
  if (options.googlemail && parsed.asciiDomain === 'googlemail.com') {
    domain = 'gmail.com';
    changes.push('googlemail.com written as gmail.com');
  }

  // Provider rules apply to unquoted local parts only: no provider in the table
  // hands out quoted addresses, and a tag inside quotes is not a tag.
  const provider = providerFor(options.googlemail && parsed.asciiDomain === 'googlemail.com' ? 'gmail.com' : parsed.asciiDomain);
  let local = parsed.local.text;
  if (!parsed.local.quoted) {
    const separator = provider ? provider.tagSeparator : options.tagsForAllDomains ? '+' : null;
    if (options.removeTags && separator) {
      const untagged = removeTag(local, separator);
      if (untagged !== local) changes.push(`${separator}tag removed`);
      local = untagged;
    }
    if (provider?.ignores && options[provider.ignores.option]) {
      const removed = provider.ignores.characters.filter((char) => local.includes(char));
      const kept = [...local].filter((char) => !removed.includes(char)).join('');
      // Like a tag, the characters stay if nothing else would be left.
      if (removed.length > 0 && kept !== '') {
        local = kept;
        changes.push(`${list(removed.map((char) => CHARACTER_NAMES[char] ?? char))} removed`);
      }
    }
  }
  if (options.lowercaseLocal && local.toLowerCase() !== local) {
    local = local.toLowerCase();
    changes.push('local part lowercased');
  }

  const written = formatLocal(local);
  if (parsed.local.quoted && !written.startsWith('"')) changes.push('needless quotes removed');
  return { ok: true, normalized: `${written}@${domain}`, provider, changes };
}

/** Normalizes every address in `text`. */
export function normalizeAll(text: string, options: Options): Result {
  const entries: Entry[] = [];
  const addresses: string[] = [];
  const firstIndex = new Map<string, number>();
  let invalid = 0;
  let duplicates = 0;

  for (const input of splitEntries(text)) {
    const split = splitNameAddress(input);
    const result = split.ok ? normalizeAddress(split.address, options) : split;
    if (!result.ok) {
      entries.push({ ok: false, input, reason: result.reason });
      invalid++;
      continue;
    }
    const earlier = firstIndex.get(result.normalized);
    const entry: Entry = {
      ok: true,
      input,
      name: split.ok ? split.name : undefined,
      normalized: result.normalized,
      provider: result.provider?.name,
      changes: result.changes,
    };
    if (earlier === undefined) {
      firstIndex.set(result.normalized, entries.length);
      addresses.push(result.normalized);
    } else {
      entry.duplicateOf = earlier;
      duplicates++;
      if (!options.dedupe) addresses.push(result.normalized);
    }
    entries.push(entry);
  }
  return { entries, addresses, invalid, duplicates };
}
